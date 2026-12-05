import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { sendWhatsAppTemplate, whatsappConfigured } from "@/lib/whatsapp";
import { fillTemplate } from "@/lib/messages";
import type { Clinic } from "@/lib/types";

export const maxDuration = 60;

/**
 * Rodado todo dia pela Vercel Cron (vercel.json).
 * 1) Lembrete de confirmação para consultas de amanhã ainda não lembradas.
 * 2) Alerta de retorno para pacientes sem visita há N meses (no máximo 1 alerta a cada 60 dias).
 * Sem a WhatsApp Cloud API configurada, nada é enviado: a equipe envia pelos links em "Confirmações e retornos".
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY ausente" }, { status: 500 });
  const sb = supabaseAdmin();
  const base = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, "");
  const out = { lembretes: 0, retornos: 0, falhas: 0, pulado: [] as string[] };
  const { data: clinics } = await sb.from("clinics").select("*");

  for (const c of (clinics ?? []) as Clinic[]) {
    // Fuso da clínica: "amanhã" calculado no horário local dela
    const local = new Date(new Date().toLocaleString("en-US", { timeZone: c.timezone }));
    const offsetMs = new Date().getTime() - local.getTime();
    const tStart = new Date(local.getFullYear(), local.getMonth(), local.getDate() + 1).getTime() + offsetMs;
    const tEnd = tStart + 86400000;

    if (whatsappConfigured("lembrete")) {
      const { data: appts } = await sb.from("appointments").select("id, starts_at, confirm_token, guest_name, guest_phone, patient_id, patients(name, phone)")
        .eq("clinic_id", c.id).eq("status", "agendado").is("reminder_sent_at", null)
        .gte("starts_at", new Date(tStart).toISOString()).lt("starts_at", new Date(tEnd).toISOString());
      for (const a of (appts ?? []) as unknown as { id: string; starts_at: string; confirm_token: string; guest_name: string | null; guest_phone: string | null; patient_id: string | null; patients: { name: string; phone: string | null } | null }[]) {
        const phone = a.patients?.phone || a.guest_phone;
        if (!phone) continue;
        const startsLocal = new Date(new Date(a.starts_at).toLocaleString("en-US", { timeZone: c.timezone })).toISOString();
        const body = fillTemplate(c.settings.msg_confirmacao, { paciente: a.patients?.name ?? a.guest_name, clinica: c.name, starts_at: startsLocal, link: `${base}/confirmar/${a.confirm_token}` });
        try {
          await sendWhatsAppTemplate("lembrete", phone, body);
          await sb.from("appointments").update({ reminder_sent_at: new Date().toISOString() }).eq("id", a.id);
          await sb.from("notifications").insert({ clinic_id: c.id, kind: "confirmacao", appointment_id: a.id, patient_id: a.patient_id, to_phone: phone, body, status: "enviado" });
          out.lembretes++;
        } catch (e) {
          out.falhas++;
          await sb.from("notifications").insert({ clinic_id: c.id, kind: "confirmacao", appointment_id: a.id, patient_id: a.patient_id, to_phone: phone, body, status: "falhou", error: String(e).slice(0, 500) });
        }
      }
    } else out.pulado.push("lembretes: WhatsApp não configurado");

    if (whatsappConfigured("retorno")) {
      const months = c.settings.return_months || 6;
      const cutoff = new Date(local); cutoff.setMonth(cutoff.getMonth() - months);
      const lastAlert = new Date(local); lastAlert.setDate(lastAlert.getDate() - 60);
      const { data: pats } = await sb.from("patients").select("id, name, phone")
        .eq("clinic_id", c.id).eq("archived", false).not("phone", "is", null)
        .lt("last_visit", cutoff.toISOString().slice(0, 10))
        .or(`last_return_alert.is.null,last_return_alert.lt.${lastAlert.toISOString().slice(0, 10)}`)
        .limit(50);
      for (const p of pats ?? []) {
        // não alertar quem já tem consulta futura
        const { count } = await sb.from("appointments").select("id", { count: "exact", head: true }).eq("patient_id", p.id).gte("starts_at", new Date().toISOString()).neq("status", "cancelado");
        if (count) continue;
        const body = fillTemplate(c.settings.msg_retorno, { paciente: p.name, clinica: c.name, link: `${base}/agendar/${c.slug}` });
        try {
          await sendWhatsAppTemplate("retorno", p.phone!, body);
          await sb.from("patients").update({ last_return_alert: local.toISOString().slice(0, 10) }).eq("id", p.id);
          await sb.from("notifications").insert({ clinic_id: c.id, kind: "retorno", patient_id: p.id, to_phone: p.phone, body, status: "enviado" });
          out.retornos++;
        } catch (e) {
          out.falhas++;
          await sb.from("notifications").insert({ clinic_id: c.id, kind: "retorno", patient_id: p.id, to_phone: p.phone, body, status: "falhou", error: String(e).slice(0, 500) });
        }
      }
    } else out.pulado.push("retornos: WhatsApp não configurado");
  }
  return NextResponse.json(out);
}

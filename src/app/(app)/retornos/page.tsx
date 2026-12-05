"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import type { Appointment, Patient } from "@/lib/types";
import { addDays, fmtDate, fmtDateTime, fmtTime, ymd } from "@/lib/format";
import { appUrl, fillTemplate, waLink } from "@/lib/messages";

interface Notif { id: string; kind: string; status: string; to_phone: string | null; created_at: string; error: string | null; patients: { name: string } | null }

export default function RetornosPage() {
  const { sb, clinic, toast } = useClinic();
  const [tab, setTab] = useState<"confirmar" | "retorno" | "historico">("confirmar");
  const [days, setDays] = useState(1);
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [pats, setPats] = useState<Patient[]>([]);
  const [hideAlerted, setHideAlerted] = useState(true);
  const [log, setLog] = useState<Notif[]>([]);
  const [auto, setAuto] = useState<{ lembrete: boolean; retorno: boolean; cron: boolean } | null>(null);

  const load = useCallback(async () => {
    const s = addDays(new Date(new Date().setHours(0, 0, 0, 0)), days);
    const { data: a } = await sb.from("appointments").select("*, patients(name, phone, alerts)").in("status", ["agendado", "confirmado"])
      .gte("starts_at", s.toISOString()).lt("starts_at", addDays(s, 1).toISOString()).order("starts_at");
    setAppts((a as Appointment[]) ?? []);
    const cutoff = new Date(); cutoff.setMonth(cutoff.getMonth() - (clinic.settings.return_months || 6));
    let q = sb.from("patients").select("*").eq("archived", false).lt("last_visit", ymd(cutoff)).order("last_visit").limit(300);
    if (hideAlerted) q = q.or(`last_return_alert.is.null,last_return_alert.lt.${ymd(addDays(new Date(), -30))}`);
    const { data: p } = await q;
    // remove quem já tem consulta futura
    const ids = (p ?? []).map((x) => x.id);
    const { data: fut } = ids.length ? await sb.from("appointments").select("patient_id").in("patient_id", ids).gte("starts_at", new Date().toISOString()).neq("status", "cancelado") : { data: [] };
    const has = new Set((fut ?? []).map((f) => f.patient_id));
    setPats(((p as Patient[]) ?? []).filter((x) => !has.has(x.id)));
    const { data: n } = await sb.from("notifications").select("id, kind, status, to_phone, created_at, error, patients(name)").order("created_at", { ascending: false }).limit(100);
    setLog((n as unknown as Notif[]) ?? []);
  }, [sb, days, hideAlerted, clinic.settings.return_months]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { fetch("/api/whatsapp/status").then((r) => r.json()).then(setAuto).catch(() => {}); }, []);

  const confirmMsg = (a: Appointment) => fillTemplate(clinic.settings.msg_confirmacao, { paciente: a.patients?.name ?? a.guest_name, clinica: clinic.name, starts_at: a.starts_at, link: `${appUrl()}/confirmar/${a.confirm_token}` });
  const returnMsg = (p: Patient) => fillTemplate(clinic.settings.msg_retorno, { paciente: p.name, clinica: clinic.name, link: `${appUrl()}/agendar/${clinic.slug}` });
  const sentConfirm = async (a: Appointment) => {
    await sb.from("appointments").update({ reminder_sent_at: new Date().toISOString() }).eq("id", a.id);
    await sb.from("notifications").insert({ clinic_id: clinic.id, kind: "confirmacao", appointment_id: a.id, patient_id: a.patient_id, to_phone: a.patients?.phone ?? a.guest_phone, body: confirmMsg(a), status: "manual" });
    setTimeout(load, 500);
  };
  const sentReturn = async (p: Patient) => {
    await sb.from("patients").update({ last_return_alert: ymd(new Date()) }).eq("id", p.id);
    await sb.from("notifications").insert({ clinic_id: clinic.id, kind: "retorno", patient_id: p.id, to_phone: p.phone, body: returnMsg(p), status: "manual" });
    setTimeout(load, 500);
  };
  const markConfirmed = async (a: Appointment) => { await sb.from("appointments").update({ status: "confirmado", confirmed_at: new Date().toISOString() }).eq("id", a.id); toast("Confirmada"); load(); };

  const pend = appts.filter((a) => a.status === "agendado");
  return (
    <>
      <div className="head">
        <div><h1>Confirmações e retornos</h1><div className="sub">Lembretes por WhatsApp com link de confirmação e alertas de retorno a cada {clinic.settings.return_months} meses</div></div>
      </div>
      {auto && (
        <div className={auto.lembrete && auto.cron ? "ok" : "alert"}>
          {auto.lembrete && auto.cron
            ? "Envio automático ativo: todo dia de manhã o sistema envia os lembretes das consultas de amanhã" + (auto.retorno ? " e os alertas de retorno." : ".")
            : "Envio automático desligado (WhatsApp Business API não configurada). Envie com um clique pelos botões abaixo; cada um abre o WhatsApp com a mensagem pronta."}
        </div>
      )}
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === "confirmar"} onClick={() => setTab("confirmar")}>Confirmar consultas ({pend.length})</button>
        <button role="tab" aria-selected={tab === "retorno"} onClick={() => setTab("retorno")}>Retornos vencidos ({pats.length})</button>
        <button role="tab" aria-selected={tab === "historico"} onClick={() => setTab("historico")}>Histórico de envios</button>
      </div>

      {tab === "confirmar" && <>
        <div className="row" style={{ marginBottom: 12 }}>
          {[[1, "Amanhã"], [2, "Depois de amanhã"], [0, "Hoje"]].map(([d, l]) => <button key={d} className={"btn sm " + (days === d ? "" : "ghost")} onClick={() => setDays(d as number)}>{l}</button>)}
          <span className="small mute">{fmtDate(ymd(addDays(new Date(), days)))}</span>
        </div>
        {appts.length === 0 && <div className="empty">Nenhuma consulta neste dia.</div>}
        <div className="scroll"><table className="stack"><tbody>
          {appts.map((a) => {
            const phone = a.patients?.phone || a.guest_phone;
            return (
              <tr key={a.id}>
                <td data-l="Hora" className="num" style={{ textAlign: "left", fontWeight: 800, fontSize: 18 }}>{fmtTime(a.starts_at)}</td>
                <td data-l="Paciente"><b>{a.patients?.name ?? a.guest_name}</b><div className="small mute">{a.procedure} · {phone || "sem telefone"}</div></td>
                <td data-l="Situação">{a.status === "confirmado" ? <span className="chip on">confirmada</span> : a.reminder_sent_at ? <span className="chip st-chegou">lembrete enviado {fmtDateTime(a.reminder_sent_at)}</span> : <span className="chip st-agendado">aguardando</span>}</td>
                <td data-l="" className="nowrap">
                  {a.status === "agendado" && phone && <a className="btn wa sm" target="_blank" rel="noreferrer" href={waLink(phone, confirmMsg(a))} onClick={() => sentConfirm(a)}>Enviar lembrete</a>}
                  {a.status === "agendado" && <button className="btn ghost sm" style={{ marginLeft: 4 }} onClick={() => markConfirmed(a)}>Confirmou por telefone</button>}
                </td>
              </tr>
            );
          })}
        </tbody></table></div>
      </>}

      {tab === "retorno" && <>
        <label className="chk"><input type="checkbox" checked={hideAlerted} onChange={(e) => setHideAlerted(e.target.checked)} /> Ocultar quem recebeu alerta nos últimos 30 dias</label>
        {pats.length === 0 && <div className="empty">Nenhum paciente com retorno vencido.</div>}
        <div className="scroll"><table className="stack">
          <thead><tr><th>Paciente</th><th>Última visita</th><th>Último alerta</th><th /></tr></thead>
          <tbody>
            {pats.map((p) => (
              <tr key={p.id}>
                <td data-l="Paciente"><Link href={`/pacientes/${p.id}`}><b>{p.name}</b></Link><div className="small mute">{p.phone || "sem telefone"}</div></td>
                <td data-l="Última visita">{fmtDate(p.last_visit)}</td>
                <td data-l="Último alerta">{fmtDate(p.last_return_alert)}</td>
                <td data-l="">{p.phone && <a className="btn wa sm" target="_blank" rel="noreferrer" href={waLink(p.phone, returnMsg(p))} onClick={() => sentReturn(p)}>Convidar para retorno</a>}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </>}

      {tab === "historico" && (
        <div className="scroll"><table className="stack">
          <thead><tr><th>Quando</th><th>Tipo</th><th>Paciente</th><th>Envio</th></tr></thead>
          <tbody>
            {log.map((n) => (
              <tr key={n.id}>
                <td data-l="Quando" className="nowrap">{fmtDateTime(n.created_at)}</td>
                <td data-l="Tipo">{n.kind}</td>
                <td data-l="Paciente">{n.patients?.name ?? n.to_phone}</td>
                <td data-l="Envio">{n.status === "enviado" ? <span className="chip on">automático</span> : n.status === "manual" ? <span className="chip st-agendado">pela equipe</span> : <span className="chip off" title={n.error ?? ""}>falhou</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>{log.length === 0 && <div className="empty">Nenhum envio registrado.</div>}</div>
      )}
    </>
  );
}

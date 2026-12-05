import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { requireMember } from "@/lib/supabase/server";
import { AI_MODEL, FALLBACK_BETA, SYSTEM_ASSISTANT, aiConfigured, anthropic } from "@/lib/ai";

export const maxDuration = 60;

const Body = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(20000) })).min(1).max(40),
  incluirDados: z.boolean().default(true),
});

/** Resumo dos dados da clínica para a IA (sem dados sensíveis de saúde). */
async function clinicContext(sb: NonNullable<Awaited<ReturnType<typeof requireMember>>>["sb"], role: string, tz: string) {
  const now = new Date();
  const fmt = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: tz });
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const end = new Date(start); end.setDate(end.getDate() + 1);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const [{ data: today }, { count: pacientes }, { data: mes }, { count: orcAbertos }] = await Promise.all([
    sb.from("appointments").select("starts_at, status, procedure, patients(name), guest_name, members(name)")
      .gte("starts_at", start.toISOString()).lt("starts_at", end.toISOString()).order("starts_at"),
    sb.from("patients").select("id", { count: "exact", head: true }).eq("archived", false),
    sb.from("appointments").select("status").gte("starts_at", monthStart.toISOString()).lt("starts_at", end.toISOString()),
    sb.from("budgets").select("id", { count: "exact", head: true }).eq("status", "aberto"),
  ]);
  const st = (s: string) => (mes ?? []).filter((a) => a.status === s).length;
  let fin = "";
  if (role === "admin" || role === "financeiro") {
    const { data: tx } = await sb.from("transactions").select("type, amount, paid_at, due_date")
      .gte("due_date", monthStart.toISOString().slice(0, 10));
    const sum = (f: (t: { type: string; paid_at: string | null }) => boolean) =>
      (tx ?? []).filter(f).reduce((s, t) => s + Number(t.amount), 0);
    fin = `\nFinanceiro do mês: receitas recebidas R$ ${sum((t) => t.type === "receita" && !!t.paid_at).toFixed(2)}, ` +
      `a receber R$ ${sum((t) => t.type === "receita" && !t.paid_at).toFixed(2)}, despesas pagas R$ ${sum((t) => t.type === "despesa" && !!t.paid_at).toFixed(2)}.`;
  }
  type Row = { starts_at: string; status: string; procedure: string | null; guest_name: string | null; patients: { name: string } | { name: string }[] | null; members: { name: string } | { name: string }[] | null };
  const nm = (x: Row["patients"]) => (Array.isArray(x) ? x[0]?.name : x?.name) ?? "";
  const agenda = ((today ?? []) as Row[]).map((a) =>
    `- ${new Date(a.starts_at).toLocaleTimeString("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" })} ${nm(a.patients) || a.guest_name} · ${a.procedure ?? "consulta"} · ${nm(a.members)} · ${a.status}`).join("\n");
  return `Dados atuais da clínica (${fmt(now)}):
Pacientes ativos: ${pacientes ?? 0}. Orçamentos em aberto: ${orcAbertos ?? 0}.
Consultas no mês até hoje: ${(mes ?? []).length} (atendidas ${st("atendido")}, faltas ${st("faltou")}, canceladas ${st("cancelado")}).${fin}
Agenda de hoje:
${agenda || "(sem consultas)"}`;
}

export async function POST(req: NextRequest) {
  const auth = await requireMember();
  if (!auth) return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  if (!aiConfigured()) return NextResponse.json({ error: "IA não configurada (ANTHROPIC_API_KEY)" }, { status: 503 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "dados inválidos" }, { status: 400 });
  const { messages, incluirDados } = parsed.data;
  if (messages[messages.length - 1].role !== "user") return NextResponse.json({ error: "dados inválidos" }, { status: 400 });

  const clinic = Array.isArray(auth.member.clinics) ? auth.member.clinics[0] : auth.member.clinics;
  const tz = (clinic as { timezone?: string } | null)?.timezone ?? "America/Sao_Paulo";
  const ctx = incluirDados ? await clinicContext(auth.sb, auth.member.role, tz) : "";
  const system = `${SYSTEM_ASSISTANT}\n\nClínica: ${(clinic as { name?: string } | null)?.name ?? ""}. Usuário: ${auth.member.name} (${auth.member.role}).`;

  const stream = anthropic().beta.messages.stream({
    model: AI_MODEL,
    max_tokens: 16000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    output_config: { effort: "low" },
    system,
    messages: ctx
      ? [{ role: "user", content: ctx }, { role: "assistant", content: "Entendido, tenho os dados atuais da clínica." }, ...messages]
      : messages,
  });

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") controller.enqueue(encoder.encode("\n\n[A IA não pôde responder a esta solicitação.]"));
      } catch (e) {
        const msg = e instanceof Anthropic.RateLimitError ? "Muitas solicitações. Aguarde um instante." : "Falha ao falar com a IA.";
        controller.enqueue(encoder.encode("\n\n[" + msg + "]"));
      } finally {
        controller.close();
      }
    },
    cancel() { stream.abort(); },
  });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

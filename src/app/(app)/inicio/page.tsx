"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import type { Appointment, Patient } from "@/lib/types";
import { STATUS_LABEL, addDays, brl, firstName, fmtTime, weekday, ymd } from "@/lib/format";
import { waLink } from "@/lib/messages";

interface Data {
  today: Appointment[]; online: Appointment[]; returns: number; tasks: { id: string; title: string; due_date: string | null }[];
  birthdays: Pick<Patient, "id" | "name" | "phone">[]; receber: number; recebido: number;
}

export default function Inicio() {
  const { sb, clinic, me, canFinance } = useClinic();
  const [d, setD] = useState<Data | null>(null);

  useEffect(() => {
    (async () => {
      const s = new Date(); s.setHours(0, 0, 0, 0);
      const mStart = ymd(new Date(s.getFullYear(), s.getMonth(), 1));
      const cutoff = new Date(s); cutoff.setMonth(cutoff.getMonth() - (clinic.settings.return_months || 6));
      const [today, online, returns, tasks, pats, tx] = await Promise.all([
        sb.from("appointments").select("*, patients(name, phone, alerts)").gte("starts_at", s.toISOString()).lt("starts_at", addDays(s, 1).toISOString()).neq("status", "cancelado").order("starts_at"),
        sb.from("appointments").select("*").eq("source", "online").is("patient_id", null).gte("starts_at", new Date().toISOString()).neq("status", "cancelado").order("starts_at").limit(10),
        sb.from("patients").select("id", { count: "exact", head: true }).eq("archived", false).lt("last_visit", ymd(cutoff)),
        sb.from("tasks").select("id, title, due_date").neq("status", "feito").or(`assignee_id.eq.${me.id},assignee_id.is.null`).order("due_date", { nullsFirst: false }).limit(6),
        sb.from("patients").select("id, name, phone, birth_date").eq("archived", false).not("birth_date", "is", null).limit(5000),
        canFinance ? sb.from("transactions").select("type, amount, paid_at, due_date").eq("type", "receita").gte("due_date", mStart) : Promise.resolve({ data: [] }),
      ]);
      const md = `-${String(s.getMonth() + 1).padStart(2, "0")}-${String(s.getDate()).padStart(2, "0")}`;
      const txs = (tx.data ?? []) as { amount: number; paid_at: string | null }[];
      setD({
        today: (today.data as Appointment[]) ?? [], online: (online.data as Appointment[]) ?? [], returns: returns.count ?? 0,
        tasks: tasks.data ?? [],
        birthdays: ((pats.data ?? []) as (Patient)[]).filter((p) => p.birth_date?.endsWith(md)),
        receber: txs.filter((t) => !t.paid_at).reduce((a, t) => a + Number(t.amount), 0),
        recebido: txs.filter((t) => t.paid_at).reduce((a, t) => a + Number(t.amount), 0),
      });
    })();
  }, [sb, clinic.settings.return_months, me.id, canFinance]);

  if (!d) return <div className="empty">Carregando…</div>;
  const next = d.today.filter((a) => ["agendado", "confirmado", "chegou"].includes(a.status));
  const cnt = (st: string) => d.today.filter((a) => a.status === st).length;
  const h = new Date().getHours();

  return (
    <>
      <div className="head">
        <div><h1>{h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"}, {firstName(me.name)}</h1><div className="sub">{weekday(new Date())}</div></div>
        <div className="row"><Link className="btn coral" href="/agenda">Abrir agenda</Link><Link className="btn ghost" href="/atendimentos">Painel de atendimentos</Link></div>
      </div>
      <div className="kpis">
        <div className="kpi"><b>{d.today.length}</b><span>Consultas hoje</span><small>{cnt("confirmado")} confirmadas · {cnt("agendado")} sem confirmação</small></div>
        <div className="kpi"><b>{cnt("chegou") + cnt("em_atendimento")}</b><span>Na clínica agora</span><small>{cnt("atendido")} atendidos · {cnt("faltou")} faltas</small></div>
        <div className="kpi"><b>{d.returns}</b><span>Pacientes para retorno</span><small><Link href="/retornos">Ver lista</Link></small></div>
        {canFinance && <div className="kpi"><b>{brl(d.recebido)}</b><span>Recebido no mês</span><small>{brl(d.receber)} a receber</small></div>}
      </div>
      <div className="cols">
        <div className="card">
          <h2>Próximos de hoje</h2>
          {next.length === 0 && <p className="mute">Nenhum paciente aguardando.</p>}
          <div className="ag">
            {next.slice(0, 8).map((a) => (
              <div className="ag-row" key={a.id}>
                <div className="t">{fmtTime(a.starts_at)}</div>
                <div><div className="who">{a.patients?.name ?? a.guest_name}</div><div className="small mute">{a.procedure || "Consulta"}</div></div>
                <span className={"chip st-" + a.status}>{STATUS_LABEL[a.status]}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          {d.online.length > 0 && (
            <div className="card">
              <h2>Agendamentos online novos</h2>
              {d.online.map((a) => (
                <div key={a.id} className="small" style={{ marginBottom: 8 }}>
                  <b>{a.guest_name}</b> · {new Date(a.starts_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}<br />
                  <span className="mute">{a.procedure} · {a.guest_phone}</span>
                </div>
              ))}
              <Link className="btn ghost sm" href="/agenda">Vincular na agenda</Link>
            </div>
          )}
          <div className="card">
            <h2>Minhas tarefas</h2>
            {d.tasks.length === 0 ? <p className="mute small">Nada pendente.</p> : d.tasks.map((t) => <div key={t.id} className="small" style={{ marginBottom: 6 }}>• {t.title}{t.due_date && <span className="mute"> · até {t.due_date.split("-").reverse().join("/")}</span>}</div>)}
            <Link className="btn ghost sm" href="/planejamento">Planejamento</Link>
          </div>
          {d.birthdays.length > 0 && (
            <div className="card">
              <h2>Aniversariantes de hoje</h2>
              {d.birthdays.map((p) => (
                <div key={p.id} className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
                  <Link href={`/pacientes/${p.id}`}>{p.name}</Link>
                  {p.phone && <a className="btn wa sm" target="_blank" rel="noreferrer" href={waLink(p.phone, `Feliz aniversário, ${firstName(p.name)}! Toda a equipe da ${clinic.name} deseja um ótimo dia.`)}>Parabenizar</a>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import type { Appointment, ApptStatus } from "@/lib/types";
import { addDays, fmtTime } from "@/lib/format";
import { appUrl } from "@/lib/messages";

const LANES: { key: string; title: string; st: ApptStatus[] }[] = [
  { key: "esperando", title: "Aguardando chegada", st: ["agendado", "confirmado"] },
  { key: "recepcao", title: "Na recepção", st: ["chegou"] },
  { key: "atendimento", title: "Em atendimento", st: ["em_atendimento"] },
  { key: "fim", title: "Finalizados", st: ["atendido", "faltou"] },
];

const mins = (from: string | null, now: number) => (from ? Math.max(0, Math.round((now - +new Date(from)) / 60000)) : 0);

export default function AtendimentosPage() {
  const { sb, members, clinic, me, toast } = useClinic();
  const [list, setList] = useState<Appointment[]>([]);
  const [now, setNow] = useState(Date.now());
  const [onlyMine, setOnlyMine] = useState(false);

  const load = useCallback(async () => {
    const s = new Date(); s.setHours(0, 0, 0, 0);
    const { data } = await sb.from("appointments").select("*, patients(name, phone, alerts)")
      .gte("starts_at", s.toISOString()).lt("starts_at", addDays(s, 1).toISOString()).neq("status", "cancelado").order("starts_at");
    setList((data as Appointment[]) ?? []);
  }, [sb]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const ch = sb.channel("painel").on("postgres_changes", { event: "*", schema: "public", table: "appointments" }, () => load()).subscribe();
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => { sb.removeChannel(ch); clearInterval(t); };
  }, [sb, load]);

  const upd = async (a: Appointment, patch: Partial<Appointment>) => {
    const { error } = await sb.from("appointments").update(patch).eq("id", a.id);
    if (error) toast("Erro: " + error.message); else load();
  };
  const call = (a: Appointment) => {
    const room = a.room || window.prompt("Sala ou consultório para a chamada:", "Consultório 1") || "Consultório";
    upd(a, { status: "em_atendimento", called_at: new Date().toISOString(), started_at: new Date().toISOString(), room });
  };
  const recall = (a: Appointment) => upd(a, { called_at: new Date().toISOString() });

  const shown = onlyMine ? list.filter((a) => a.professional_id === me.id) : list;
  const waiting = list.filter((a) => a.status === "chegou");
  const avgWait = waiting.length ? Math.round(waiting.reduce((s, a) => s + mins(a.checked_in_at, now), 0) / waiting.length) : 0;
  const name = (a: Appointment) => a.patients?.name ?? a.guest_name ?? "Paciente";

  return (
    <>
      <div className="head">
        <div><h1>Painel de atendimentos</h1><div className="sub">Hoje · {waiting.length} na recepção{waiting.length ? ` · espera média ${avgWait} min` : ""}</div></div>
        <div className="row">
          {me.attends && <label className="chk" style={{ margin: 0 }}><input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Só meus pacientes</label>}
          <a className="btn ghost" href="/tv" target="_blank" rel="noreferrer">Abrir tela da TV</a>
          <button className="btn ghost" onClick={async () => { const u = `${appUrl()}/checkin/${clinic.slug}`; try { await navigator.clipboard.writeText(u); toast("Link de check-in copiado"); } catch { toast(u); } }}>Link de autoatendimento</button>
        </div>
      </div>
      <div className="board">
        {LANES.map((l) => {
          const items = shown.filter((a) => l.st.includes(a.status));
          return (
            <section className="lane" key={l.key} aria-label={l.title}>
              <h3><span>{l.title}</span><span className="mute">{items.length}</span></h3>
              {items.length === 0 && <p className="small mute">—</p>}
              {items.map((a) => {
                const late = l.key === "esperando" && +new Date(a.starts_at) < now - 10 * 60000;
                const w = mins(a.checked_in_at, now);
                return (
                  <div className="tick" key={a.id} style={late ? { borderColor: "var(--coral)" } : undefined}>
                    <div className="row" style={{ justifyContent: "space-between" }}>
                      <b className="num" style={{ textAlign: "left" }}>{fmtTime(a.starts_at)}</b>
                      {a.status === "chegou" && <span className={"chip " + (w > 20 ? "off" : "st-chegou")}>{w} min</span>}
                      {a.status === "em_atendimento" && a.room && <span className="chip st-em_atendimento">{a.room}</span>}
                      {a.status === "faltou" && <span className="chip st-faltou">faltou</span>}
                      {late && <span className="chip off">atrasado</span>}
                    </div>
                    <div style={{ fontWeight: 700, marginTop: 4 }}>{a.patient_id ? <Link href={`/pacientes/${a.patient_id}`}>{name(a)}</Link> : name(a)}</div>
                    <div className="small mute">{a.procedure || "Consulta"} · {members.find((m) => m.id === a.professional_id)?.name ?? "—"}</div>
                    {a.patients?.alerts && <div className="small down">{a.patients.alerts}</div>}
                    <div className="row" style={{ marginTop: 8, gap: 6 }}>
                      {l.key === "esperando" && <>
                        <button className="btn sm" onClick={() => upd(a, { status: "chegou", checked_in_at: new Date().toISOString() })}>Check-in</button>
                        <button className="btn danger sm" onClick={() => upd(a, { status: "faltou" })}>Faltou</button>
                      </>}
                      {l.key === "recepcao" && <button className="btn coral sm" onClick={() => call(a)}>Chamar</button>}
                      {l.key === "atendimento" && <>
                        <button className="btn ghost sm" onClick={() => recall(a)}>Chamar de novo</button>
                        <button className="btn sm" onClick={() => upd(a, { status: "atendido", finished_at: new Date().toISOString() })}>Finalizar</button>
                      </>}
                      {l.key === "fim" && a.patient_id && <Link className="btn ghost sm" href={`/pacientes/${a.patient_id}#prontuario`}>Prontuário</Link>}
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </>
  );
}

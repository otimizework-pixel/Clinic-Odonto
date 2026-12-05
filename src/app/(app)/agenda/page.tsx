"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { professionals, useClinic } from "@/components/ClinicProvider";
import { AppointmentModal, draftFrom, type ApptDraft } from "@/components/AppointmentModal";
import type { Appointment, ApptStatus } from "@/lib/types";
import { STATUS_LABEL, addDays, fmtTime, pad, parseYmd, weekday, ymd } from "@/lib/format";
import { appUrl, fillTemplate, waLink } from "@/lib/messages";

interface Slot { starts_at: string; ends_at: string }

export default function AgendaPage() {
  const { sb, clinic, members, toast } = useClinic();
  const pros = professionals(members);
  const [day, setDay] = useState(ymd(new Date()));
  const [pro, setPro] = useState<string>("");
  const [list, setList] = useState<Appointment[]>([]);
  const [week, setWeek] = useState<Record<string, number>>({});
  const [free, setFree] = useState<Slot[]>([]);
  const [showFree, setShowFree] = useState(true);
  const [edit, setEdit] = useState<ApptDraft | null>(null);
  const [finder, setFinder] = useState(false);

  const load = useCallback(async () => {
    const s = parseYmd(day), e = addDays(s, 1);
    let q = sb.from("appointments").select("*, patients(name, phone, alerts)")
      .gte("starts_at", s.toISOString()).lt("starts_at", e.toISOString()).order("starts_at");
    if (pro) q = q.eq("professional_id", pro);
    const { data } = await q;
    setList((data as Appointment[]) ?? []);
    // contagem da semana
    const ws = addDays(s, -s.getDay()), we = addDays(ws, 7);
    let wq = sb.from("appointments").select("starts_at").gte("starts_at", ws.toISOString()).lt("starts_at", we.toISOString()).neq("status", "cancelado");
    if (pro) wq = wq.eq("professional_id", pro);
    const { data: wk } = await wq;
    const c: Record<string, number> = {};
    (wk ?? []).forEach((a) => { const k = ymd(new Date(a.starts_at)); c[k] = (c[k] ?? 0) + 1; });
    setWeek(c);
    if (pro) {
      const { data: fs } = await sb.rpc("free_slots", { p_day: day, p_professional: pro });
      setFree((fs as Slot[]) ?? []);
    } else setFree([]);
  }, [sb, day, pro]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const ch = sb.channel("agenda").on("postgres_changes", { event: "*", schema: "public", table: "appointments" }, () => load()).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [sb, load]);
  useEffect(() => { if (!pro && pros.length === 1) setPro(pros[0].id); }, [pros, pro]);

  const setStatus = async (a: Appointment, st: ApptStatus) => {
    const extra: Record<string, string> = {};
    if (st === "confirmado") extra.confirmed_at = new Date().toISOString();
    if (st === "chegou") extra.checked_in_at = new Date().toISOString();
    const { error } = await sb.from("appointments").update({ status: st, ...extra }).eq("id", a.id);
    if (error) toast("Erro: " + error.message); else load();
  };

  const confirmMsg = (a: Appointment) => fillTemplate(clinic.settings.msg_confirmacao, {
    paciente: a.patients?.name ?? a.guest_name, clinica: clinic.name, starts_at: a.starts_at,
    link: `${appUrl()}/confirmar/${a.confirm_token}`,
  });

  const rows = useMemo(() => {
    type R = { kind: "a"; a: Appointment; t: number } | { kind: "f"; s: Slot; t: number };
    const r: R[] = list.map((a) => ({ kind: "a" as const, a, t: +new Date(a.starts_at) }));
    if (showFree) free.forEach((s) => r.push({ kind: "f", s, t: +new Date(s.starts_at) }));
    return r.sort((x, y) => x.t - y.t);
  }, [list, free, showFree]);

  const s = parseYmd(day);
  const ws = addDays(s, -s.getDay());
  const proColor = (id: string | null) => members.find((m) => m.id === id)?.color ?? "var(--brand)";
  const newAt = (iso?: string) => {
    const d = iso ? new Date(iso) : new Date();
    setEdit({ date: iso ? ymd(d) : day, time: iso ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : "09:00",
      duration: clinic.settings.slot_minutes || 30, professional_id: pro || pros[0]?.id || null });
  };
  const active = list.filter((a) => a.status !== "cancelado");

  return (
    <>
      <div className="head">
        <div>
          <h1>Agenda</h1>
          <div className="sub">{weekday(s)} · {active.length} consulta{active.length === 1 ? "" : "s"}</div>
        </div>
        <div className="row">
          <button className="btn ghost" onClick={() => setFinder(true)}>Próximo horário livre</button>
          <button className="btn coral" onClick={() => newAt()}>+ Nova consulta</button>
        </div>
      </div>

      <div className="row" style={{ marginBottom: 14 }}>
        <button className="btn ghost sm" onClick={() => setDay(ymd(addDays(s, -1)))} aria-label="Dia anterior">‹</button>
        <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} style={{ width: "auto" }} />
        <button className="btn ghost sm" onClick={() => setDay(ymd(addDays(s, 1)))} aria-label="Próximo dia">›</button>
        <button className="btn ghost sm" onClick={() => setDay(ymd(new Date()))}>Hoje</button>
        <select value={pro} onChange={(e) => setPro(e.target.value)} style={{ width: "auto" }} aria-label="Profissional">
          <option value="">Todos os profissionais</option>
          {pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {pro && <label className="chk" style={{ margin: 0 }}><input type="checkbox" checked={showFree} onChange={(e) => setShowFree(e.target.checked)} /> Mostrar horários livres</label>}
      </div>

      <div className="row" style={{ marginBottom: 18, gap: 6 }}>
        {Array.from({ length: 7 }, (_, i) => addDays(ws, i)).map((d) => {
          const k = ymd(d);
          return (
            <button key={k} onClick={() => setDay(k)} className={"btn sm " + (k === day ? "" : "ghost")} style={{ flex: "1 1 80px", flexDirection: "column", gap: 0, minHeight: 52 }}>
              <span style={{ fontSize: 12, opacity: .8 }}>{d.toLocaleDateString("pt-BR", { weekday: "short" })} {d.getDate()}</span>
              <b>{week[k] ?? 0}</b>
            </button>
          );
        })}
      </div>

      <div className="ag">
        {rows.length === 0 && <div className="empty">Nenhuma consulta neste dia.{!pro && pros.length > 1 && " Escolha um profissional para ver os horários livres."}</div>}
        {rows.map((r) => r.kind === "f" ? (
          <div className="ag-free" key={"f" + r.s.starts_at}>
            <span className="num" style={{ textAlign: "left" }}>{fmtTime(r.s.starts_at)}</span>
            <span>Livre · <button onClick={() => newAt(r.s.starts_at)}>agendar</button></span>
          </div>
        ) : (
          <div className="ag-row" key={r.a.id} style={{ opacity: r.a.status === "cancelado" ? .5 : 1 }}>
            <div className="t">{fmtTime(r.a.starts_at)}<small>{Math.round((+new Date(r.a.ends_at) - +new Date(r.a.starts_at)) / 60000)} min</small></div>
            <div className="bar" style={{ ["--c" as string]: proColor(r.a.professional_id) }}>
              <div className="who">
                {r.a.patient_id ? <Link href={`/pacientes/${r.a.patient_id}`}>{r.a.patients?.name}</Link> : <>{r.a.guest_name} <span className="chip st-chegou">online · novo</span></>}
                {r.a.source === "online" && r.a.patient_id && <span className="chip st-confirmado" style={{ marginLeft: 6 }}>online</span>}
              </div>
              <div className="small mute">
                {r.a.procedure || "Consulta"} · {members.find((m) => m.id === r.a.professional_id)?.name ?? "sem profissional"}
                {(r.a.patients?.phone || r.a.guest_phone) && <> · {r.a.patients?.phone || r.a.guest_phone}</>}
              </div>
              {r.a.patients?.alerts && <div className="small down">Atenção: {r.a.patients.alerts}</div>}
            </div>
            <div className="act row" style={{ gap: 6 }}>
              <select value={r.a.status} onChange={(e) => setStatus(r.a, e.target.value as ApptStatus)} className={"chip st-" + r.a.status} style={{ width: "auto", minHeight: 34 }} aria-label="Situação">
                {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              {(r.a.patients?.phone || r.a.guest_phone) && ["agendado"].includes(r.a.status) && (
                <a className="btn wa sm" target="_blank" rel="noreferrer" href={waLink(r.a.patients?.phone || r.a.guest_phone, confirmMsg(r.a))}>Confirmar</a>
              )}
              <button className="btn ghost sm" onClick={() => setEdit(draftFrom(r.a))}>Editar</button>
            </div>
          </div>
        ))}
      </div>

      {edit && <AppointmentModal draft={edit} onClose={() => setEdit(null)} onSaved={load} />}
      {finder && <SlotFinder onClose={() => setFinder(false)} onPick={(iso, p) => { setFinder(false); setPro(p); newAt(iso); }} />}
    </>
  );
}

/** Agenda inteligente: procura os próximos horários livres nos próximos 21 dias. */
function SlotFinder({ onClose, onPick }: { onClose: () => void; onPick: (iso: string, pro: string) => void }) {
  const { sb, members, procedures, clinic } = useClinic();
  const pros = professionals(members);
  const [pro, setPro] = useState(pros[0]?.id ?? "");
  const [dur, setDur] = useState(clinic.settings.slot_minutes || 30);
  const [period, setPeriod] = useState<"qualquer" | "manha" | "tarde">("qualquer");
  const [res, setRes] = useState<Slot[] | null>(null);
  const [busy, setBusy] = useState(false);

  const search = async () => {
    setBusy(true);
    const out: Slot[] = [];
    for (let i = 0; i < 21 && out.length < 9; i++) {
      const d = ymd(addDays(new Date(), i));
      const { data } = await sb.rpc("free_slots", { p_day: d, p_professional: pro, p_duration: dur });
      for (const s of (data as Slot[]) ?? []) {
        const h = new Date(s.starts_at).getHours();
        if (period === "manha" && h >= 12) continue;
        if (period === "tarde" && h < 12) continue;
        out.push(s);
        if (out.length >= 9) break;
      }
    }
    setRes(out); setBusy(false);
  };

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label="Próximo horário livre">
        <h2>Próximo horário livre</h2>
        <div className="g2">
          <label className="f">Profissional
            <select value={pro} onChange={(e) => setPro(e.target.value)}>{pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          </label>
          <label className="f">Procedimento (define a duração)
            <select onChange={(e) => setDur(Number(e.target.value))} defaultValue="">
              <option value="" disabled>Escolha…</option>
              {procedures.map((p) => <option key={p.id} value={p.duration_min}>{p.name} ({p.duration_min} min)</option>)}
            </select>
          </label>
          <label className="f">Duração (min)<input type="number" min={5} step={5} value={dur} onChange={(e) => setDur(Number(e.target.value) || 30)} /></label>
          <label className="f">Período
            <select value={period} onChange={(e) => setPeriod(e.target.value as typeof period)}>
              <option value="qualquer">Qualquer</option><option value="manha">Manhã</option><option value="tarde">Tarde</option>
            </select>
          </label>
        </div>
        <button className="btn" onClick={search} disabled={!pro || busy}>{busy ? "Procurando…" : "Procurar"}</button>
        {res && (res.length === 0
          ? <p className="mute" style={{ marginTop: 12 }}>Nenhum horário livre nos próximos 21 dias.</p>
          : <div className="slots" style={{ marginTop: 14 }}>
              {res.map((s) => (
                <button key={s.starts_at} onClick={() => onPick(s.starts_at, pro)} style={{ padding: 6 }}>
                  <span className="small" style={{ display: "block", fontWeight: 500 }}>{new Date(s.starts_at).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" })}</span>
                  {fmtTime(s.starts_at)}
                </button>
              ))}
            </div>)}
        <div className="foot"><button className="btn ghost" onClick={onClose}>Fechar</button></div>
      </div>
    </div>
  );
}

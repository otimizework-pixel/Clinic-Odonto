"use client";
import { use, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { addDays, fmtTime, ymd } from "@/lib/format";

interface PubClinic { id: string; name: string; phone: string | null; address: string | null; logo_url: string | null; primary_color: string; online_booking: boolean; professionals: { id: string; name: string; specialty: string | null }[] }
interface Slot { starts_at: string }
const MOTIVOS = ["Avaliação / primeira consulta", "Limpeza", "Dor ou urgência", "Clareamento e estética", "Aparelho ortodôntico", "Implante", "Retorno", "Outro"];
const ERRORS: Record<string, string> = {
  horario_indisponivel: "Esse horário acabou de ser ocupado. Escolha outro.", dados_invalidos: "Confira o nome e o celular com DDD.",
  limite_atingido: "Você já fez vários pedidos hoje. Fale com a clínica por telefone.", clinica_indisponivel: "Agendamento online indisponível.",
};

export default function Agendar({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const sb = supabaseBrowser();
  const [c, setC] = useState<PubClinic | null | undefined>(undefined);
  const [pro, setPro] = useState("");
  const [day, setDay] = useState(ymd(new Date()));
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [f, setF] = useState({ name: "", phone: "", motivo: MOTIVOS[0] });
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    sb.rpc("public_clinic", { p_slug: slug }).then(({ data }) => {
      const pc = data as PubClinic | null;
      setC(pc); if (pc?.professionals[0]) setPro(pc.professionals[0].id);
    });
  }, [sb, slug]);
  useEffect(() => {
    if (!pro) return;
    setSlots(null); setPick(null);
    sb.rpc("public_slots", { p_slug: slug, p_day: day, p_professional: pro }).then(({ data }) => setSlots((data as Slot[]) ?? []));
  }, [sb, slug, day, pro, tick]);

  const book = async (e: React.FormEvent) => {
    e.preventDefault(); if (!pick) return;
    setBusy(true); setErr(null);
    const { data, error } = await sb.rpc("public_book", { p_slug: slug, p_starts_at: pick, p_professional: pro, p_name: f.name, p_phone: f.phone, p_procedure: f.motivo });
    setBusy(false);
    if (error) { const k = Object.keys(ERRORS).find((x) => error.message.includes(x)); setErr(k ? ERRORS[k] : "Não foi possível agendar. Tente novamente."); if (k === "horario_indisponivel") setTick((t) => t + 1); return; }
    setDone(data as string);
  };

  if (c === undefined) return <div className="pub"><div className="hero"><h1>Carregando…</h1></div></div>;
  if (!c || !c.online_booking) return <div className="pub"><div className="hero"><h1>Agendamento indisponível</h1><p>Entre em contato com a clínica.</p></div></div>;
  const days = Array.from({ length: 14 }, (_, i) => addDays(new Date(), i));

  return (
    <div className="pub" style={{ ["--brand" as string]: c.primary_color }}>
      <div className="hero">
        {c.logo_url && <img src={c.logo_url} alt="" />}
        <h1 style={{ marginTop: 10 }}>{c.name}</h1>
        <p style={{ opacity: .85 }}>Agende sua consulta online{c.address ? ` · ${c.address}` : ""}</p>
      </div>
      <div className="box">
        {done ? (
          <>
            <div className="ok"><b>Pedido de agendamento enviado!</b><br />{new Date(pick!).toLocaleString("pt-BR", { weekday: "long", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" })}</div>
            <p>A clínica vai entrar em contato pelo WhatsApp para confirmar. Você também pode acompanhar ou cancelar por este link:</p>
            <a className="btn" href={`/confirmar/${done}`}>Ver meu agendamento</a>
          </>
        ) : (
          <form onSubmit={book}>
            {err && <div className="err">{err}</div>}
            {c.professionals.length > 1 && (
              <label className="f">Profissional
                <select value={pro} onChange={(e) => setPro(e.target.value)}>{c.professionals.map((p) => <option key={p.id} value={p.id}>{p.name}{p.specialty ? ` — ${p.specialty}` : ""}</option>)}</select>
              </label>
            )}
            {c.professionals.length === 0 && <div className="alert">Nenhum profissional disponível para agendamento online.</div>}
            <div className="f">Dia</div>
            <div className="row" style={{ overflowX: "auto", flexWrap: "nowrap", paddingBottom: 6, marginBottom: 10 }}>
              {days.map((d) => (
                <button type="button" key={ymd(d)} onClick={() => setDay(ymd(d))} className={"btn sm " + (ymd(d) === day ? "" : "ghost")} style={{ flexDirection: "column", gap: 0, minWidth: 64, minHeight: 56 }}>
                  <span style={{ fontSize: 12 }}>{d.toLocaleDateString("pt-BR", { weekday: "short" })}</span><b>{d.getDate()}</b>
                </button>
              ))}
            </div>
            <div className="f">Horário</div>
            {slots === null ? <p className="mute">Carregando horários…</p> : slots.length === 0 ? <p className="mute">Sem horários livres neste dia.</p> : (
              <div className="slots" style={{ marginBottom: 14 }}>
                {slots.map((s) => <button type="button" key={s.starts_at} aria-pressed={pick === s.starts_at} onClick={() => setPick(s.starts_at)}>{fmtTime(s.starts_at)}</button>)}
              </div>
            )}
            {pick && <>
              <label className="f">Nome completo<input required minLength={3} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></label>
              <label className="f">Celular com DDD (WhatsApp)<input required type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel" placeholder="(11) 99999-9999" /></label>
              <label className="f">Motivo<select value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })}>{MOTIVOS.map((m) => <option key={m}>{m}</option>)}</select></label>
              <button className="btn" style={{ width: "100%" }} disabled={busy}>{busy ? "Enviando…" : "Agendar"}</button>
              <p className="small mute" style={{ marginTop: 10 }}>Seus dados são usados só para o agendamento, conforme a LGPD.</p>
            </>}
          </form>
        )}
        {c.phone && <p className="small mute" style={{ marginTop: 16 }}>Dúvidas: {c.phone}</p>}
      </div>
    </div>
  );
}

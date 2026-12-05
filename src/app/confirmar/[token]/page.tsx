"use client";
import { use, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

interface Info { status: string; starts_at: string; procedure: string | null; patient: string; professional: string | null; clinic: string; clinic_phone: string | null; address: string | null; logo_url: string | null; primary_color: string; timezone: string }

export default function Confirmar({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const sb = supabaseBrowser();
  const [i, setI] = useState<Info | null | undefined>(undefined);
  const [msg, setMsg] = useState<string | null>(null);
  const valid = /^[0-9a-f-]{36}$/i.test(token);
  const load = () => { if (!valid) { setI(null); return; } sb.rpc("public_appointment", { p_token: token }).then(({ data }) => setI(data as Info | null)); };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (a: "confirmar" | "cancelar") => {
    const { data } = await sb.rpc("public_confirm", { p_token: token, p_action: a });
    setMsg(data === "confirmado" ? "Presença confirmada. Até lá!" : data === "cancelado" ? "Consulta cancelada. Se quiser, agende um novo horário com a clínica." : "Não foi possível alterar esta consulta.");
    load();
  };
  if (i === undefined) return <div className="pub"><div className="hero"><h1>Carregando…</h1></div></div>;
  if (!i) return <div className="pub"><div className="hero"><h1>Consulta não encontrada</h1></div></div>;
  const when = new Date(i.starts_at).toLocaleString("pt-BR", { timeZone: i.timezone, weekday: "long", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="pub" style={{ ["--brand" as string]: i.primary_color }}>
      <div className="hero">{i.logo_url && <img src={i.logo_url} alt="" />}<h1 style={{ marginTop: 10 }}>{i.clinic}</h1></div>
      <div className="box">
        <h2>Olá, {i.patient}!</h2>
        <p style={{ fontSize: 20 }}><b>{when}</b></p>
        <p>{i.procedure}{i.professional ? ` com ${i.professional}` : ""}</p>
        {i.address && <p className="small mute">{i.address}</p>}
        {msg && <div className="ok">{msg}</div>}
        {i.status === "agendado" && (
          <div className="row"><button className="btn" onClick={() => act("confirmar")}>Confirmar presença</button><button className="btn danger" onClick={() => act("cancelar")}>Não poderei ir</button></div>
        )}
        {i.status === "confirmado" && <div className="row"><span className="chip on">Confirmada</span><button className="btn danger sm" onClick={() => act("cancelar")}>Cancelar</button></div>}
        {i.status === "cancelado" && <span className="chip off">Cancelada</span>}
        {i.clinic_phone && <p className="small mute" style={{ marginTop: 16 }}>Precisa remarcar? Fale com a clínica: {i.clinic_phone}</p>}
      </div>
    </div>
  );
}

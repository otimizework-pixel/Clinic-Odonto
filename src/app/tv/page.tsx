"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { firstName } from "@/lib/format";

interface Call { id: string; name: string; room: string | null; called_at: string }

/** Tela de chamada para a TV da recepção: mostra o último paciente chamado e toca um aviso sonoro. */
export default function TvPage() {
  const { sb, clinic } = useClinic();
  const [calls, setCalls] = useState<Call[]>([]);
  const [clock, setClock] = useState(new Date());
  const [sound, setSound] = useState(false);
  const last = useRef<string | null>(null);

  const chime = useCallback(() => {
    try {
      const ctx = new AudioContext();
      [880, 660].forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.25, ctx.currentTime + i * 0.35);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.35 + 0.33);
        o.start(ctx.currentTime + i * 0.35); o.stop(ctx.currentTime + i * 0.35 + 0.34);
      });
    } catch { /* navegador sem áudio */ }
  }, []);

  const load = useCallback(async () => {
    const s = new Date(); s.setHours(0, 0, 0, 0);
    const { data } = await sb.from("appointments").select("id, room, called_at, guest_name, patients(name)")
      .gte("starts_at", s.toISOString()).not("called_at", "is", null).order("called_at", { ascending: false }).limit(6);
    const rows = ((data ?? []) as unknown as { id: string; room: string | null; called_at: string; guest_name: string | null; patients: { name: string } | null }[])
      .map((r) => ({ id: r.id, room: r.room, called_at: r.called_at, name: r.patients?.name ?? r.guest_name ?? "Paciente" }));
    setCalls(rows);
    const key = rows[0] ? rows[0].id + rows[0].called_at : null;
    if (key && last.current && key !== last.current && sound) chime();
    last.current = key;
  }, [sb, sound, chime]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const ch = sb.channel("tv").on("postgres_changes", { event: "UPDATE", schema: "public", table: "appointments" }, () => load()).subscribe();
    const t = setInterval(() => setClock(new Date()), 15000);
    const poll = setInterval(load, 20000);
    return () => { sb.removeChannel(ch); clearInterval(t); clearInterval(poll); };
  }, [sb, load]);

  const now = calls[0];
  return (
    <div className="tv" style={{ ["--brand" as string]: clinic.primary_color }}>
      <div className="row" style={{ justifyContent: "space-between", fontSize: "clamp(18px,2vw,30px)" }}>
        <b>{clinic.name}</b>
        <span>{clock.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
      </div>
      <div className="now" style={{ display: "grid", placeContent: "center" }}>
        {now ? <>
          <span>Paciente</span>
          <b>{firstName(now.name)} {now.name.trim().split(/\s+/).slice(-1)[0] !== firstName(now.name) ? now.name.trim().split(/\s+/).slice(-1)[0][0] + "." : ""}</b>
          <span>dirija-se ao <b style={{ display: "inline", fontSize: "inherit" }}>{now.room ?? "consultório"}</b></span>
        </> : <span>Aguardando chamadas</span>}
      </div>
      <div>
        {!sound && <button className="btn coral" onClick={() => { setSound(true); chime(); }}>Ativar som de chamada</button>}
        <div className="hist" style={{ marginTop: 12 }}>
          {calls.slice(1).map((c) => <div key={c.id}>{firstName(c.name)} · {c.room ?? "—"} · {new Date(c.called_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</div>)}
        </div>
      </div>
    </div>
  );
}

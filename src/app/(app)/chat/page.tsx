"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { fmtDateTime } from "@/lib/format";

interface Msg { id: string; channel: string; author_id: string | null; content: string; created_at: string }
const CHANNELS: [string, string][] = [["geral", "Geral"], ["recepcao", "Recepção"], ["clinico", "Clínico"], ["financeiro", "Financeiro"]];

export default function ChatPage() {
  const { sb, clinic, me, members, isAdmin } = useClinic();
  const [ch, setCh] = useState("geral");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [unread, setUnread] = useState<Record<string, number>>({});
  const end = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data } = await sb.from("messages").select("*").eq("channel", ch).order("created_at", { ascending: false }).limit(200);
    setMsgs(((data as Msg[]) ?? []).reverse());
    setUnread((u) => ({ ...u, [ch]: 0 }));
  }, [sb, ch]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const sub = sb.channel("chat-" + clinic.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (p) => {
        const m = p.new as Msg;
        if (m.channel === ch) setMsgs((x) => (x.some((y) => y.id === m.id) ? x : [...x, m]));
        else setUnread((u) => ({ ...u, [m.channel]: (u[m.channel] ?? 0) + 1 }));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, (p) => setMsgs((x) => x.filter((y) => y.id !== (p.old as Msg).id)))
      .subscribe();
    return () => { sb.removeChannel(sub); };
  }, [sb, ch, clinic.id]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = text.trim(); if (!c) return;
    setText("");
    const { data } = await sb.from("messages").insert({ clinic_id: clinic.id, channel: ch, author_id: me.id, content: c }).select().single();
    if (data) setMsgs((x) => (x.some((y) => y.id === data.id) ? x : [...x, data as Msg]));
  };
  const del = async (m: Msg) => { await sb.from("messages").delete().eq("id", m.id); setMsgs((x) => x.filter((y) => y.id !== m.id)); };
  const who = (id: string | null) => members.find((m) => m.id === id);

  return (
    <>
      <div className="head"><div><h1>Chat da equipe</h1><div className="sub">Mensagens internas em tempo real. Para dados de pacientes, prefira o prontuário.</div></div></div>
      <div className="tabs" role="tablist">
        {CHANNELS.map(([k, l]) => <button key={k} role="tab" aria-selected={ch === k} onClick={() => setCh(k)}>{l}{unread[k] ? <span className="chip off" style={{ marginLeft: 6 }}>{unread[k]}</span> : null}</button>)}
      </div>
      <div className="chat">
        <div className="log" aria-live="polite">
          {msgs.length === 0 && <div className="empty">Nenhuma mensagem em #{ch}.</div>}
          {msgs.map((m) => {
            const a = who(m.author_id), mine = m.author_id === me.id;
            return (
              <div key={m.id} className={"msg" + (mine ? " me" : "")}>
                <small><b style={{ color: a?.color }}>{a?.name ?? "Ex-membro"}</b> · {fmtDateTime(m.created_at)}
                  {(mine || isAdmin) && <button onClick={() => del(m)} style={{ all: "unset", cursor: "pointer", marginLeft: 8 }} aria-label="Apagar mensagem">✕</button>}</small>
                {m.content}
              </div>
            );
          })}
          <div ref={end} />
        </div>
        <form onSubmit={send} className="row" style={{ paddingTop: 10 }}>
          <input className="grow" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Mensagem em #${ch}`} maxLength={4000} aria-label="Mensagem" />
          <button className="btn">Enviar</button>
        </form>
      </div>
    </>
  );
}

"use client";
import { useEffect, useRef, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { VoiceButton } from "@/components/VoiceButton";

interface M { role: "user" | "assistant"; content: string }
const SUGESTOES = [
  "Como está a agenda de hoje? Quem ainda não confirmou?",
  "Escreva uma mensagem de WhatsApp para pacientes que faltaram, convidando a remarcar.",
  "Explique em linguagem simples o que é um tratamento de canal.",
  "Analise nossos números do mês e sugira 3 ações para reduzir faltas.",
  "Crie um roteiro de atendimento telefônico para quem pede orçamento de implante.",
  "Monte um plano de metas trimestrais para aumentar a conversão de orçamentos.",
];

export default function AssistentePage() {
  const { me, toast } = useClinic();
  const [msgs, setMsgs] = useState<M[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [dados, setDados] = useState(true);
  const end = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs]);

  const ask = async (q: string) => {
    if (!q.trim() || busy) return;
    const hist: M[] = [...msgs, { role: "user", content: q.trim() }];
    setMsgs([...hist, { role: "assistant", content: "" }]); setText(""); setBusy(true);
    abort.current = new AbortController();
    try {
      const r = await fetch("/api/ia/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: hist.slice(-20), incluirDados: dados }), signal: abort.current.signal });
      if (!r.ok || !r.body) { const j = await r.json().catch(() => ({})); throw new Error(j.error ?? "Falha na IA"); }
      const rd = r.body.getReader(); const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        const chunk = dec.decode(value, { stream: true });
        setMsgs((x) => { const y = [...x]; y[y.length - 1] = { role: "assistant", content: y[y.length - 1].content + chunk }; return y; });
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") { toast((e as Error).message); setMsgs((x) => x.slice(0, -1)); }
    }
    setBusy(false);
  };

  return (
    <>
      <div className="head">
        <div><h1>Assistente IA</h1><div className="sub">Tira dúvidas, escreve mensagens para pacientes e analisa os números da clínica</div></div>
        <div className="row">
          <label className="chk" style={{ margin: 0 }}><input type="checkbox" checked={dados} onChange={(e) => setDados(e.target.checked)} /> Usar dados da agenda e indicadores</label>
          {msgs.length > 0 && <button className="btn ghost sm" onClick={() => setMsgs([])}>Nova conversa</button>}
        </div>
      </div>
      <div className="chat">
        <div className="log">
          {msgs.length === 0 && (
            <div>
              <p className="mute">Olá, {me.name.split(" ")[0]}. Experimente:</p>
              <div className="g2">{SUGESTOES.map((s) => <button key={s} className="btn ghost" style={{ whiteSpace: "normal", textAlign: "left", justifyContent: "flex-start", height: "auto", padding: 12 }} onClick={() => ask(s)}>{s}</button>)}</div>
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={"msg" + (m.role === "user" ? " me" : "")}>
              {m.content || (busy && i === msgs.length - 1 ? "Pensando…" : "")}
              {m.role === "assistant" && m.content && !busy && (
                <div><button className="btn ghost sm" style={{ marginTop: 8 }} onClick={async () => { try { await navigator.clipboard.writeText(m.content); toast("Copiado"); } catch { /* sem permissão */ } }}>Copiar</button></div>
              )}
            </div>
          ))}
          <div ref={end} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="row" style={{ paddingTop: 10 }}>
          <VoiceButton onText={(t) => setText((x) => (x ? x + " " : "") + t)} label="Falar" />
          <input className="grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Pergunte ou peça algo" aria-label="Pergunta" />
          {busy ? <button type="button" className="btn ghost" onClick={() => abort.current?.abort()}>Parar</button> : <button className="btn">Enviar</button>}
        </form>
        <p className="small mute">As respostas da IA podem conter erros. Decisões clínicas são do cirurgião-dentista responsável.</p>
      </div>
    </>
  );
}

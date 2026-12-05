"use client";
import { useEffect, useRef, useState } from "react";

/* Web Speech API (Chrome, Edge, Safari). Não há tipos oficiais no TypeScript. */
type Rec = {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
};

export function speechSupported() {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/** Botão de ditado: entrega o texto reconhecido (em português) a cada frase concluída. */
export function VoiceButton({ onText, label = "Ditar", onStop }: { onText: (t: string) => void; label?: string; onStop?: () => void }) {
  const [on, setOn] = useState(false);
  const [interim, setInterim] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);
  const rec = useRef<Rec | null>(null);
  const cb = useRef(onText); cb.current = onText;
  const stopCb = useRef(onStop); stopCb.current = onStop;

  useEffect(() => { setSupported(speechSupported()); return () => rec.current?.stop(); }, []);

  const toggle = () => {
    if (on) { rec.current?.stop(); return; }
    const w = window as unknown as Record<string, new () => Rec>;
    const R = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!R) return;
    const r = new R();
    r.lang = "pt-BR"; r.continuous = true; r.interimResults = true;
    r.onresult = (e) => {
      let tmp = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) cb.current(res[0].transcript.trim());
        else tmp += res[0].transcript;
      }
      setInterim(tmp);
    };
    r.onerror = (e) => setErr(e.error === "not-allowed" ? "Permita o uso do microfone no navegador." : "Falha no reconhecimento de voz.");
    r.onend = () => { setOn(false); setInterim(""); stopCb.current?.(); };
    rec.current = r; setErr(null); r.start(); setOn(true);
  };

  if (!supported) return <span className="small mute">Ditado por voz: use Chrome, Edge ou Safari.</span>;
  return (
    <span className={"mic" + (on ? " rec" : "")}>
      <button type="button" className="btn sm" onClick={toggle} aria-pressed={on}>
        {on ? "Parar ditado" : <><MicIcon />{label}</>}
      </button>
      {on && <span className="small mute">{interim || "Ouvindo…"}</span>}
      {err && <span className="small down">{err}</span>}
    </span>
  );
}

function MicIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

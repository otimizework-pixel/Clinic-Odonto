"use client";
import { use, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/** Totem de autoatendimento: o paciente digita o celular e faz o check-in da consulta de hoje. */
export default function Checkin({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const sb = supabaseBrowser();
  const [c, setC] = useState<{ name: string; logo_url: string | null; primary_color: string } | null>(null);
  const [phone, setPhone] = useState("");
  const [res, setRes] = useState<{ ok: boolean; name?: string; time?: string; reason?: string } | null>(null);
  useEffect(() => { sb.rpc("public_clinic", { p_slug: slug }).then(({ data }) => setC(data)); }, [sb, slug]);
  useEffect(() => { if (!res) return; const t = setTimeout(() => { setRes(null); setPhone(""); }, 8000); return () => clearTimeout(t); }, [res]);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data } = await sb.rpc("public_checkin", { p_slug: slug, p_phone: phone });
    setRes(data ?? { ok: false });
  };
  const key = (k: string) => setPhone((p) => (k === "⌫" ? p.slice(0, -1) : p.length < 15 ? p + k : p));
  return (
    <div className="pub" style={{ ["--brand" as string]: c?.primary_color ?? "#0b3c5d" }}>
      <div className="hero">{c?.logo_url && <img src={c.logo_url} alt="" />}<h1 style={{ marginTop: 10 }}>{c?.name ?? "Check-in"}</h1><p>Chegou para sua consulta? Faça seu check-in.</p></div>
      <div className="box" style={{ textAlign: "center" }}>
        {res ? (
          res.ok ? <div className="ok" style={{ fontSize: 22 }}>Bem-vindo(a), <b>{res.name}</b>!<br />Check-in feito para {res.time}. Aguarde ser chamado(a).</div>
            : <div className="err" style={{ fontSize: 18 }}>{res.reason === "sem_consulta" ? "Não encontramos consulta para hoje com este celular. Procure a recepção." : "Confira o número digitado."}</div>
        ) : (
          <form onSubmit={go}>
            <label className="f">Seu celular com DDD
              <input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} style={{ fontSize: 28, textAlign: "center", letterSpacing: 2 }} required />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, margin: "12px 0" }}>
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map((k, i) => k ? <button type="button" key={i} className="btn ghost" style={{ fontSize: 24, minHeight: 60 }} onClick={() => key(k)} aria-label={k === "⌫" ? "Apagar" : k}>{k}</button> : <span key={i} />)}
            </div>
            <button className="btn" style={{ width: "100%", minHeight: 56, fontSize: 18 }}>Fazer check-in</button>
          </form>
        )}
      </div>
    </div>
  );
}

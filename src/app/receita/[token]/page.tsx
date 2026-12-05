"use client";
import { use, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

interface R { kind: string; items: { medicamento: string; posologia: string; quantidade?: string }[]; notes: string | null; created_at: string; patient: string; professional: string | null; cro: string | null; clinic: string; clinic_phone: string | null; address: string | null; cnpj: string | null; logo_url: string | null; primary_color: string }
const TITLE: Record<string, string> = { receita: "Receituário", atestado: "Atestado", orientacao: "Orientações" };

export default function Receita({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const sb = supabaseBrowser();
  const [r, setR] = useState<R | null | undefined>(undefined);
  useEffect(() => {
    if (!/^[0-9a-f-]{36}$/i.test(token)) { setR(null); return; }
    sb.rpc("public_prescription", { p_token: token }).then(({ data }) => setR(data));
  }, [sb, token]);
  if (r === undefined) return <div className="pub"><div className="hero"><h1>Carregando…</h1></div></div>;
  if (!r) return <div className="pub"><div className="hero"><h1>Documento não encontrado</h1></div></div>;
  return (
    <div className="pub" style={{ ["--brand" as string]: r.primary_color }}>
      <div className="hero noprint"><h1>{TITLE[r.kind]}</h1><p>{r.clinic}</p></div>
      <div className="box" style={{ maxWidth: 720 }}>
        <div className="row" style={{ justifyContent: "space-between", borderBottom: "2px solid var(--brand)", paddingBottom: 12, marginBottom: 16 }}>
          <div className="row">{r.logo_url && <img src={r.logo_url} alt="" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 10 }} />}<div><b style={{ fontSize: 20 }}>{r.clinic}</b><div className="small">{[r.address, r.clinic_phone, r.cnpj && `CNPJ ${r.cnpj}`].filter(Boolean).join(" · ")}</div></div></div>
          <b>{TITLE[r.kind]}</b>
        </div>
        <p><b>Paciente:</b> {r.patient}</p>
        {r.items.length > 0 && (
          <ol style={{ paddingLeft: 22 }}>
            {r.items.map((i, k) => <li key={k} style={{ marginBottom: 14 }}><b>{i.medicamento}</b>{i.quantidade && <span> — {i.quantidade}</span>}<div>{i.posologia}</div></li>)}
          </ol>
        )}
        {r.notes && <p style={{ whiteSpace: "pre-wrap" }}>{r.notes}</p>}
        <div style={{ marginTop: 56, textAlign: "center" }}>
          <div style={{ borderTop: "1px solid var(--ink)", width: 280, margin: "0 auto", paddingTop: 6 }}>{r.professional}{r.cro && <div className="small">CRO {r.cro}</div>}</div>
          <p className="small" style={{ marginTop: 12 }}>{new Date(r.created_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}</p>
        </div>
        <div className="row noprint" style={{ justifyContent: "center", marginTop: 20 }}><button className="btn" onClick={() => window.print()}>Imprimir ou salvar em PDF</button></div>
        <p className="small mute noprint" style={{ textAlign: "center", marginTop: 10 }}>Para dispensação na farmácia, apresente a via assinada fornecida pelo profissional quando exigida.</p>
      </div>
    </div>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { VoiceButton } from "@/components/VoiceButton";
import type { Patient } from "@/lib/types";
import { ANAMNESE, anamneseAlerts, type AnamneseAnswers } from "@/lib/anamnese";
import { estruturar } from "@/lib/ditado";
import { fmtDateTime } from "@/lib/format";

interface Row { id: string; answers: AnamneseAnswers; created_at: string; members: { name: string } | null }

export function AnamneseTab({ p, onAlerts }: { p: Patient; onAlerts: () => void }) {
  const { sb, clinic, me, toast } = useClinic();
  const [hist, setHist] = useState<Row[]>([]);
  const [a, setA] = useState<AnamneseAnswers>({});
  const [fala, setFala] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await sb.from("anamneses").select("id, answers, created_at, members(name)").eq("patient_id", p.id).order("created_at", { ascending: false });
    const rows = (data as unknown as Row[]) ?? [];
    setHist(rows);
    if (rows[0]) setA(rows[0].answers);
  }, [sb, p.id]);
  useEffect(() => { load(); }, [load]);

  const fill = async () => {
    if (!fala.trim()) return;
    setBusy(true);
    try {
      const r = await estruturar<AnamneseAnswers>("anamnese", fala);
      const merged = { ...a };
      for (const [k, v] of Object.entries(r)) if (v !== null && v !== "") merged[k] = v;
      setA(merged); setFala(""); toast("Campos preenchidos pela IA. Revise antes de salvar.");
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };

  const save = async () => {
    const { error } = await sb.from("anamneses").insert({ clinic_id: clinic.id, patient_id: p.id, answers: a, created_by: me.id });
    if (error) { toast("Erro: " + error.message); return; }
    const al = anamneseAlerts(a);
    if (al.length) {
      const merged = Array.from(new Set([...(p.alerts ? p.alerts.split(" · ") : []), ...al])).join(" · ");
      await sb.from("patients").update({ alerts: merged }).eq("id", p.id);
      onAlerts();
    }
    toast("Anamnese salva"); load();
  };

  const groups = Array.from(new Set(ANAMNESE.map((q) => q.group)));
  return (
    <div className="cols">
      <div className="card">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Anamnese</h2>
          {hist[0] && <span className="small mute">Última: {fmtDateTime(hist[0].created_at)} por {hist[0].members?.name ?? "—"}</span>}
        </div>
        {groups.map((g) => (
          <fieldset key={g} style={{ border: 0, padding: 0, margin: "0 0 14px" }}>
            <legend className="small mute" style={{ fontWeight: 700, marginBottom: 6 }}>{g}</legend>
            {ANAMNESE.filter((q) => q.group === g).map((q) => q.kind === "text" ? (
              <label key={q.key} className="f">{q.label}
                <textarea rows={2} value={(a[q.key] as string) ?? ""} onChange={(e) => setA({ ...a, [q.key]: e.target.value })} />
              </label>
            ) : (
              <div key={q.key} style={{ marginBottom: 8 }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span>{q.label}</span>
                  <span className="row" style={{ gap: 4 }} role="radiogroup" aria-label={q.label}>
                    {([["Sim", true], ["Não", false]] as const).map(([l, v]) => (
                      <button key={l} type="button" role="radio" aria-checked={a[q.key] === v} className={"btn sm " + (a[q.key] === v ? (v ? "coral" : "") : "ghost")}
                        onClick={() => setA({ ...a, [q.key]: a[q.key] === v ? null : v })}>{l}</button>
                    ))}
                  </span>
                </div>
                {q.detail && a[q.key] === true && (
                  <input style={{ marginTop: 6 }} placeholder="Qual? Detalhes" value={(a[q.key + "_detalhe"] as string) ?? ""} onChange={(e) => setA({ ...a, [q.key + "_detalhe"]: e.target.value })} />
                )}
              </div>
            ))}
          </fieldset>
        ))}
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button className="btn" onClick={save}>Salvar anamnese</button>
        </div>
      </div>
      <div>
        <div className="card">
          <h2>Preencher por voz</h2>
          <p className="small mute">Dite as respostas (ex.: “paciente hipertensa, usa losartana 50 mg, alérgica a dipirona, não fuma, sente sensibilidade no frio”). A IA preenche os campos; você revisa e salva.</p>
          <VoiceButton onText={(t) => setFala((x) => (x ? x + " " : "") + t)} label="Ditar respostas" />
          <textarea style={{ marginTop: 10 }} rows={5} value={fala} onChange={(e) => setFala(e.target.value)} placeholder="A transcrição aparece aqui. Você também pode digitar." />
          <button className="btn mint" style={{ marginTop: 8 }} onClick={fill} disabled={busy || !fala.trim()}>{busy ? "Preenchendo…" : "Preencher com IA"}</button>
        </div>
        {hist.length > 1 && (
          <div className="card">
            <h3>Versões anteriores</h3>
            {hist.slice(1).map((h) => (
              <button key={h.id} className="btn ghost sm" style={{ width: "100%", marginTop: 6, justifyContent: "space-between" }} onClick={() => setA(h.answers)}>
                {fmtDateTime(h.created_at)} <span className="small mute">{h.members?.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

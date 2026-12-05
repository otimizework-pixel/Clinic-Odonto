"use client";
import { useCallback, useEffect, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { VoiceButton } from "@/components/VoiceButton";
import type { Patient } from "@/lib/types";
import { estruturar } from "@/lib/ditado";
import { fmtDateTime } from "@/lib/format";

interface Rec { id: string; content: string; teeth: string | null; created_at: string; members: { name: string; cro: string | null } | null }

export function ProntuarioTab({ p }: { p: Patient }) {
  const { sb, clinic, me, toast } = useClinic();
  const [list, setList] = useState<Rec[]>([]);
  const [text, setText] = useState("");
  const [teeth, setTeeth] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await sb.from("clinical_records").select("id, content, teeth, created_at, members(name, cro)").eq("patient_id", p.id).order("created_at", { ascending: false });
    setList((data as unknown as Rec[]) ?? []);
  }, [sb, p.id]);
  useEffect(() => { load(); }, [load]);

  const organize = async () => {
    setBusy(true);
    try {
      const r = await estruturar<{ texto: string; dentes: string | null }>("prontuario", text);
      setText(r.texto); if (r.dentes) setTeeth(r.dentes);
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };
  const save = async () => {
    if (!text.trim()) return;
    const { error } = await sb.from("clinical_records").insert({ clinic_id: clinic.id, patient_id: p.id, professional_id: me.id, content: text.trim(), teeth: teeth || null });
    if (error) { toast("Erro: " + error.message); return; }
    setText(""); setTeeth(""); toast("Evolução registrada"); load();
  };

  return (
    <div className="cols">
      <div>
        {list.length === 0 && <div className="empty">Nenhuma evolução registrada.</div>}
        {list.map((r) => (
          <div key={r.id} className="card">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <b>{fmtDateTime(r.created_at)}</b>
              <span className="small mute">{r.members?.name}{r.members?.cro ? ` · CRO ${r.members.cro}` : ""}</span>
            </div>
            {r.teeth && <div className="small" style={{ marginTop: 4 }}>Dentes: {r.teeth}</div>}
            <p style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>{r.content}</p>
          </div>
        ))}
      </div>
      <div className="card" style={{ position: "sticky", top: 16 }}>
        <h2>Nova evolução</h2>
        <VoiceButton onText={(t) => setText((x) => (x ? x + " " : "") + t)} label="Ditar evolução" />
        <textarea style={{ marginTop: 10 }} rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Descreva o atendimento: procedimento, dentes, material, anestesia, orientações…" />
        <label className="f" style={{ marginTop: 8 }}>Dentes envolvidos<input value={teeth} onChange={(e) => setTeeth(e.target.value)} placeholder="Ex.: 36, 37" /></label>
        <div className="row">
          <button className="btn mint" onClick={organize} disabled={busy || text.trim().length < 10}>{busy ? "Organizando…" : "Organizar com IA"}</button>
          <button className="btn" onClick={save} disabled={!text.trim()}>Registrar</button>
        </div>
        <p className="small mute" style={{ marginTop: 10 }}>Registros do prontuário não podem ser editados depois de salvos; para corrigir, registre uma nova evolução.</p>
      </div>
    </div>
  );
}

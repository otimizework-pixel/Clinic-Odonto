"use client";
import { useCallback, useEffect, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { Modal } from "@/components/Modal";
import { VoiceButton } from "@/components/VoiceButton";
import type { Patient, Prescription, PrescriptionItem } from "@/lib/types";
import { estruturar } from "@/lib/ditado";
import { fmtDateTime } from "@/lib/format";
import { appUrl, fillTemplate, waLink } from "@/lib/messages";

/** Modelos frequentes em odontologia. O profissional revisa doses e indicação antes de emitir. */
const MODELOS: { nome: string; itens: PrescriptionItem[] }[] = [
  { nome: "Analgésico (dipirona)", itens: [{ medicamento: "Dipirona sódica 500 mg — comprimido", posologia: "Tomar 1 comprimido de 6 em 6 horas, se dor, por até 3 dias.", quantidade: "12 comprimidos" }] },
  { nome: "Analgésico (paracetamol)", itens: [{ medicamento: "Paracetamol 750 mg — comprimido", posologia: "Tomar 1 comprimido de 6 em 6 horas, se dor, por até 3 dias.", quantidade: "12 comprimidos" }] },
  { nome: "Anti-inflamatório (ibuprofeno)", itens: [{ medicamento: "Ibuprofeno 600 mg — comprimido", posologia: "Tomar 1 comprimido de 8 em 8 horas, após as refeições, por 3 dias.", quantidade: "9 comprimidos" }] },
  { nome: "Antibiótico (amoxicilina)", itens: [{ medicamento: "Amoxicilina 500 mg — cápsula", posologia: "Tomar 1 cápsula de 8 em 8 horas por 7 dias.", quantidade: "21 cápsulas" }] },
  { nome: "Bochecho (clorexidina)", itens: [{ medicamento: "Digluconato de clorexidina 0,12% — solução para bochecho", posologia: "Bochechar 15 ml por 1 minuto, 2 vezes ao dia, por 7 dias. Não engolir.", quantidade: "1 frasco" }] },
];

export function ReceitasTab({ p }: { p: Patient }) {
  const { sb, clinic, members, toast } = useClinic();
  const [list, setList] = useState<Prescription[]>([]);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    const { data } = await sb.from("prescriptions").select("*").eq("patient_id", p.id).order("created_at", { ascending: false });
    setList((data as Prescription[]) ?? []);
  }, [sb, p.id]);
  useEffect(() => { load(); }, [load]);

  const link = (r: Prescription) => `${appUrl()}/receita/${r.public_token}`;
  const markSent = async (r: Prescription) => {
    await sb.from("prescriptions").update({ sent_at: new Date().toISOString() }).eq("id", r.id);
    await sb.from("notifications").insert({ clinic_id: clinic.id, kind: "receita", patient_id: p.id, to_phone: p.phone, body: "Receita enviada", status: "manual" });
    load();
  };
  const msg = (r: Prescription) => fillTemplate(clinic.settings.msg_receita, { paciente: p.name, clinica: clinic.name, link: link(r) });
  const kindLabel = { receita: "Receita", atestado: "Atestado", orientacao: "Orientações" };

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <span className="mute">{list.length} documento(s)</span>
        <button className="btn coral" onClick={() => setOpen(true)}>+ Nova receita</button>
      </div>
      {list.length === 0 && <div className="empty">Nenhuma receita emitida.</div>}
      {list.map((r) => (
        <div className="card" key={r.id}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <b>{kindLabel[r.kind]} · {fmtDateTime(r.created_at)}</b>
            <span className="small mute">{members.find((m) => m.id === r.professional_id)?.name}{r.sent_at ? ` · enviada ${fmtDateTime(r.sent_at)}` : ""}</span>
          </div>
          <ol style={{ margin: "8px 0", paddingLeft: 20 }}>
            {r.items.map((i, k) => <li key={k}><b>{i.medicamento}</b>{i.quantidade ? ` — ${i.quantidade}` : ""}<div className="small">{i.posologia}</div></li>)}
          </ol>
          {r.notes && <p className="small" style={{ whiteSpace: "pre-wrap" }}>{r.notes}</p>}
          <div className="row">
            {p.phone
              ? <a className="btn wa" target="_blank" rel="noreferrer" href={waLink(p.phone, msg(r))} onClick={() => markSent(r)}>Enviar pelo WhatsApp</a>
              : <span className="small mute">Cadastre o celular do paciente para enviar pelo WhatsApp.</span>}
            <a className="btn ghost" target="_blank" rel="noreferrer" href={`/receita/${r.public_token}`}>Imprimir / PDF</a>
            <button className="btn ghost sm" onClick={async () => { try { await navigator.clipboard.writeText(link(r)); toast("Link copiado"); } catch { toast(link(r)); } }}>Copiar link</button>
          </div>
        </div>
      ))}
      {open && <NovaReceita p={p} onClose={() => setOpen(false)} onSaved={load} />}
    </>
  );
}

function NovaReceita({ p, onClose, onSaved }: { p: Patient; onClose: () => void; onSaved: () => void }) {
  const { sb, clinic, me, toast } = useClinic();
  const [kind, setKind] = useState<Prescription["kind"]>("receita");
  const [items, setItems] = useState<PrescriptionItem[]>([]);
  const [notes, setNotes] = useState("");
  const [fala, setFala] = useState("");
  const [busy, setBusy] = useState(false);

  const fromVoice = async () => {
    setBusy(true);
    try {
      const r = await estruturar<{ itens: { medicamento: string; posologia: string; quantidade: string | null }[]; observacoes: string | null }>("receita", fala);
      setItems([...items, ...r.itens.map((i) => ({ medicamento: i.medicamento, posologia: i.posologia, quantidade: i.quantidade ?? "" }))]);
      if (r.observacoes) setNotes((n) => (n ? n + "\n" : "") + r.observacoes);
      setFala("");
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };
  const save = async () => {
    if (kind === "receita" && !items.length) { toast("Adicione ao menos um medicamento"); return; }
    if (kind !== "receita" && !notes.trim()) { toast("Escreva o texto do documento"); return; }
    const { error } = await sb.from("prescriptions").insert({ clinic_id: clinic.id, patient_id: p.id, professional_id: me.id, kind, items: items.filter((i) => i.medicamento.trim()), notes: notes || null });
    if (error) { toast("Erro: " + error.message); return; }
    toast("Documento emitido"); onSaved(); onClose();
  };
  const upd = (k: number, f: keyof PrescriptionItem, v: string) => setItems(items.map((x, j) => (j === k ? { ...x, [f]: v } : x)));

  return (
    <Modal title="Nova receita" onClose={onClose} wide footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn" onClick={save}>Emitir</button></>}>
      {p.alerts && <div className="err"><b>Alertas do paciente:</b> {p.alerts}</div>}
      <div className="row" style={{ marginBottom: 12 }} role="radiogroup" aria-label="Tipo">
        {(["receita", "atestado", "orientacao"] as const).map((k) => (
          <button key={k} role="radio" aria-checked={kind === k} className={"btn sm " + (kind === k ? "" : "ghost")} onClick={() => setKind(k)}>
            {{ receita: "Receita", atestado: "Atestado", orientacao: "Orientações pós-operatórias" }[k]}
          </button>
        ))}
      </div>
      {kind === "receita" && <>
        <div className="row" style={{ marginBottom: 10 }}>
          <select className="grow" value="" onChange={(e) => { const m = MODELOS.find((x) => x.nome === e.target.value); if (m) setItems([...items, ...m.itens]); }} aria-label="Modelos">
            <option value="">+ Usar modelo…</option>
            {MODELOS.map((m) => <option key={m.nome}>{m.nome}</option>)}
          </select>
          <button className="btn ghost sm" onClick={() => setItems([...items, { medicamento: "", posologia: "", quantidade: "" }])}>+ Medicamento</button>
        </div>
        <div className="card" style={{ padding: 12, marginBottom: 12 }}>
          <VoiceButton onText={(t) => setFala((x) => (x ? x + " " : "") + t)} label="Ditar receita" />
          {fala && <div className="row" style={{ marginTop: 8 }}><input className="grow" value={fala} onChange={(e) => setFala(e.target.value)} /><button className="btn mint sm" onClick={fromVoice} disabled={busy}>{busy ? "Montando…" : "Montar com IA"}</button></div>}
        </div>
        {items.map((i, k) => (
          <div key={k} className="card" style={{ padding: 12 }}>
            <div className="g2">
              <label className="f">Medicamento<input value={i.medicamento} onChange={(e) => upd(k, "medicamento", e.target.value)} /></label>
              <label className="f">Quantidade<input value={i.quantidade ?? ""} onChange={(e) => upd(k, "quantidade", e.target.value)} /></label>
            </div>
            <label className="f">Posologia<textarea rows={2} value={i.posologia} onChange={(e) => upd(k, "posologia", e.target.value)} /></label>
            <button className="btn danger sm" onClick={() => setItems(items.filter((_, j) => j !== k))}>Remover</button>
          </div>
        ))}
      </>}
      <label className="f">{kind === "receita" ? "Observações" : "Texto do documento"}
        <textarea rows={kind === "receita" ? 2 : 6} value={notes} onChange={(e) => setNotes(e.target.value)}
          placeholder={kind === "atestado" ? "Atesto para os devidos fins que o(a) paciente esteve em atendimento odontológico nesta data, das __h às __h, necessitando de __ dia(s) de repouso." : ""} />
      </label>
      <p className="small mute">Confira medicamentos, doses e alergias antes de emitir. O documento sai com seu nome e CRO (Configurações → Meu perfil).</p>
    </Modal>
  );
}

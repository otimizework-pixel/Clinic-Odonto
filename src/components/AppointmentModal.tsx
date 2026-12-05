"use client";
import { useMemo, useState } from "react";
import { Modal } from "./Modal";
import { PatientPicker, type PickedPatient } from "./PatientPicker";
import { professionals, useClinic } from "./ClinicProvider";
import type { Appointment, ApptStatus } from "@/lib/types";
import { STATUS_LABEL, pad, ymd } from "@/lib/format";

export interface ApptDraft {
  id?: string;
  patient?: PickedPatient | null;
  guest_name?: string | null;
  guest_phone?: string | null;
  professional_id?: string | null;
  date: string; // AAAA-MM-DD
  time: string; // HH:MM
  duration: number;
  procedure?: string | null;
  notes?: string | null;
  status?: ApptStatus;
  room?: string | null;
}

export function draftFrom(a: Appointment): ApptDraft {
  const s = new Date(a.starts_at), e = new Date(a.ends_at);
  return {
    id: a.id,
    patient: a.patient_id ? { id: a.patient_id, name: a.patients?.name ?? "", phone: a.patients?.phone ?? null } : null,
    guest_name: a.guest_name, guest_phone: a.guest_phone, professional_id: a.professional_id,
    date: ymd(s), time: `${pad(s.getHours())}:${pad(s.getMinutes())}`,
    duration: Math.round((e.getTime() - s.getTime()) / 60000),
    procedure: a.procedure, notes: a.notes, status: a.status, room: a.room,
  };
}

export function AppointmentModal({ draft, onClose, onSaved }: { draft: ApptDraft; onClose: () => void; onSaved: () => void }) {
  const { sb, clinic, members, procedures, toast } = useClinic();
  const pros = professionals(members);
  const [d, setD] = useState<ApptDraft>({ professional_id: pros[0]?.id ?? null, ...draft });
  const [warn, setWarn] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ApptDraft>(k: K, v: ApptDraft[K]) => { setD((x) => ({ ...x, [k]: v })); setWarn(null); };

  const range = useMemo(() => {
    const [y, m, dd] = d.date.split("-").map(Number);
    const [h, mi] = d.time.split(":").map(Number);
    const s = new Date(y, m - 1, dd, h, mi);
    return { s, e: new Date(s.getTime() + d.duration * 60000) };
  }, [d.date, d.time, d.duration]);

  const save = async (force = false) => {
    if (!d.patient && !d.guest_name) { setWarn("Escolha o paciente."); return; }
    setBusy(true);
    if (!force && d.professional_id) {
      const { data: clash } = await sb.from("appointments").select("id, starts_at, guest_name, patients(name)")
        .eq("professional_id", d.professional_id).not("status", "in", "(cancelado,faltou)")
        .lt("starts_at", range.e.toISOString()).gt("ends_at", range.s.toISOString());
      const others = (clash ?? []).filter((c) => c.id !== d.id);
      if (others.length) {
        setBusy(false);
        setWarn(`Conflito: este profissional já tem ${others.length} consulta(s) nesse horário. Salvar mesmo assim (encaixe)?`);
        return;
      }
    }
    const row = {
      clinic_id: clinic.id,
      patient_id: d.patient?.id ?? null,
      guest_name: d.patient ? null : d.guest_name,
      guest_phone: d.patient ? null : d.guest_phone,
      professional_id: d.professional_id || null,
      starts_at: range.s.toISOString(), ends_at: range.e.toISOString(),
      procedure: d.procedure || null, notes: d.notes || null, status: d.status ?? "agendado", room: d.room || null,
    };
    const { error } = d.id ? await sb.from("appointments").update(row).eq("id", d.id) : await sb.from("appointments").insert(row);
    setBusy(false);
    if (error) { toast("Erro ao salvar: " + error.message); return; }
    toast("Consulta salva"); onSaved(); onClose();
  };

  const remove = async () => {
    if (!d.id) return;
    const { error } = await sb.from("appointments").delete().eq("id", d.id);
    if (error) { toast("Erro ao excluir"); return; }
    toast("Consulta excluída"); onSaved(); onClose();
  };

  return (
    <Modal title={d.id ? "Editar consulta" : "Nova consulta"} onClose={onClose}
      footer={<>
        {d.id && <button className="btn danger" onClick={remove}>Excluir</button>}
        <button className="btn ghost" onClick={onClose}>Cancelar</button>
        {warn?.startsWith("Conflito")
          ? <button className="btn coral" disabled={busy} onClick={() => save(true)}>Salvar como encaixe</button>
          : <button className="btn" disabled={busy} onClick={() => save()}>Salvar</button>}
      </>}>
      {warn && <div className="alert">{warn}</div>}
      <label className="f">Paciente</label>
      {d.patient || !d.guest_name
        ? <PatientPicker value={d.patient ?? null} onChange={(p) => set("patient", p)} allowNew />
        : <div className="alert">Agendado online por <b>{d.guest_name}</b> ({d.guest_phone}). Vincule a um paciente:
            <div style={{ marginTop: 8 }}><PatientPicker value={null} onChange={(p) => set("patient", p)} allowNew /></div></div>}
      <div className="g2" style={{ marginTop: 12 }}>
        <label className="f">Profissional
          <select value={d.professional_id ?? ""} onChange={(e) => set("professional_id", e.target.value || null)}>
            <option value="">Sem profissional</option>
            {pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="f">Procedimento
          <input list="proc-list" value={d.procedure ?? ""} onChange={(e) => {
            const v = e.target.value; set("procedure", v);
            const p = procedures.find((x) => x.name === v); if (p) set("duration", p.duration_min);
          }} />
          <datalist id="proc-list">{procedures.filter((p) => p.active).map((p) => <option key={p.id} value={p.name} />)}</datalist>
        </label>
        <label className="f">Data<input type="date" value={d.date} onChange={(e) => set("date", e.target.value)} /></label>
        <div className="g2">
          <label className="f">Hora<input type="time" step={300} value={d.time} onChange={(e) => set("time", e.target.value)} /></label>
          <label className="f">Duração (min)<input type="number" min={5} step={5} value={d.duration} onChange={(e) => set("duration", Number(e.target.value) || 30)} /></label>
        </div>
        {d.id && (
          <label className="f">Situação
            <select value={d.status} onChange={(e) => set("status", e.target.value as ApptStatus)}>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        )}
        <label className="f">Sala / cadeira<input value={d.room ?? ""} onChange={(e) => set("room", e.target.value)} placeholder="Ex.: Consultório 1" /></label>
      </div>
      <label className="f">Observações<textarea value={d.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></label>
    </Modal>
  );
}

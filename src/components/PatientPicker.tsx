"use client";
import { useEffect, useState } from "react";
import { useClinic } from "./ClinicProvider";

export interface PickedPatient { id: string; name: string; phone: string | null }

/** Busca de paciente por nome, CPF ou telefone. */
export function PatientPicker({ value, onChange, allowNew }: {
  value: PickedPatient | null; onChange: (p: PickedPatient | null) => void; allowNew?: boolean;
}) {
  const { sb, clinic, toast } = useClinic();
  const [q, setQ] = useState("");
  const [list, setList] = useState<PickedPatient[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) { setList([]); return; }
    const t = setTimeout(async () => {
      const term = q.trim().replace(/[%,()]/g, "");
      const { data } = await sb.from("patients").select("id, name, phone")
        .eq("archived", false)
        .or(`name.ilike.%${term}%,cpf.ilike.%${term}%,phone.ilike.%${term}%`)
        .order("name").limit(8);
      setList((data as PickedPatient[]) ?? []);
    }, 250);
    return () => clearTimeout(t);
  }, [q, sb]);

  if (value) {
    return (
      <div className="row">
        <b className="grow">{value.name}</b>
        <button type="button" className="btn ghost sm" onClick={() => onChange(null)}>Trocar</button>
      </div>
    );
  }
  const create = async () => {
    const { data, error } = await sb.from("patients").insert({ clinic_id: clinic.id, name: q.trim() }).select("id, name, phone").single();
    if (error) { toast("Não foi possível cadastrar"); return; }
    onChange(data as PickedPatient);
  };
  return (
    <div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, CPF ou telefone" autoFocus />
      {list.length > 0 && (
        <div className="card" style={{ padding: 6, marginTop: 6 }}>
          {list.map((p) => (
            <button type="button" key={p.id} className="btn ghost" style={{ width: "100%", justifyContent: "space-between", border: 0 }} onClick={() => onChange(p)}>
              <span>{p.name}</span><span className="small mute">{p.phone}</span>
            </button>
          ))}
        </div>
      )}
      {allowNew && q.trim().length >= 3 && (
        <button type="button" className="btn ghost sm" style={{ marginTop: 6 }} onClick={create}>+ Cadastrar “{q.trim()}” como novo paciente</button>
      )}
    </div>
  );
}

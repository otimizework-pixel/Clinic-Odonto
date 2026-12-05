"use client";
import { useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import type { Patient } from "@/lib/types";

export function DadosTab({ p, onSaved, onArchived }: { p: Patient; onSaved: () => void; onArchived: () => void }) {
  const { sb, toast } = useClinic();
  const [f, setF] = useState({
    name: p.name, cpf: p.cpf ?? "", birth_date: p.birth_date ?? "", gender: p.gender ?? "", phone: p.phone ?? "",
    email: p.email ?? "", address: p.address ?? "", insurance: p.insurance ?? "", insurance_number: p.insurance_number ?? "",
    alerts: p.alerts ?? "", notes: p.notes ?? "", tags: p.tags.join(", "),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    const { error } = await sb.from("patients").update({
      ...f, birth_date: f.birth_date || null, tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean),
    }).eq("id", p.id);
    if (error) toast("Erro: " + error.message); else { toast("Dados salvos"); onSaved(); }
  };
  const archive = async () => {
    const { error } = await sb.from("patients").update({ archived: !p.archived }).eq("id", p.id);
    if (error) toast("Erro: " + error.message); else { toast(p.archived ? "Paciente reativado" : "Paciente arquivado"); onArchived(); }
  };
  return (
    <div className="card">
      <div className="g2">
        <label className="f">Nome completo<input value={f.name} onChange={set("name")} /></label>
        <label className="f">CPF<input value={f.cpf} onChange={set("cpf")} inputMode="numeric" /></label>
        <label className="f">Nascimento<input type="date" value={f.birth_date} onChange={set("birth_date")} /></label>
        <label className="f">Sexo
          <select value={f.gender} onChange={set("gender")}><option value="">—</option><option>Feminino</option><option>Masculino</option><option>Outro</option></select>
        </label>
        <label className="f">Celular (WhatsApp)<input type="tel" value={f.phone} onChange={set("phone")} /></label>
        <label className="f">E-mail<input type="email" value={f.email} onChange={set("email")} /></label>
        <label className="f">Convênio<input value={f.insurance} onChange={set("insurance")} /></label>
        <label className="f">Nº da carteirinha<input value={f.insurance_number} onChange={set("insurance_number")} /></label>
      </div>
      <label className="f">Endereço<input value={f.address} onChange={set("address")} /></label>
      <label className="f">Alertas de saúde (aparecem em destaque na agenda e na ficha)<textarea value={f.alerts} onChange={set("alerts")} rows={2} /></label>
      <label className="f">Observações<textarea value={f.notes} onChange={set("notes")} rows={2} /></label>
      <label className="f">Etiquetas (separadas por vírgula)<input value={f.tags} onChange={set("tags")} placeholder="ortodontia, VIP, indicação" /></label>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <button className="btn danger" onClick={archive}>{p.archived ? "Reativar paciente" : "Arquivar paciente"}</button>
        <button className="btn" onClick={save}>Salvar</button>
      </div>
    </div>
  );
}

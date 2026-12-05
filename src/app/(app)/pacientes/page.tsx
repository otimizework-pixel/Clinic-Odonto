"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { Modal } from "@/components/Modal";
import type { Patient } from "@/lib/types";
import { age, fmtDate } from "@/lib/format";

const PAGE = 50;

export default function PacientesPage() {
  const { sb, clinic, toast } = useClinic();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [list, setList] = useState<Patient[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [archived, setArchived] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const t = setTimeout(async () => {
      let query = sb.from("patients").select("*", { count: "exact" }).eq("archived", archived).order("name").range(page * PAGE, page * PAGE + PAGE - 1);
      const term = q.trim().replace(/[%,()]/g, "");
      if (term) query = query.or(`name.ilike.%${term}%,cpf.ilike.%${term}%,phone.ilike.%${term}%,email.ilike.%${term}%`);
      const { data, count: c } = await query;
      setList((data as Patient[]) ?? []); setCount(c ?? 0);
    }, 200);
    return () => clearTimeout(t);
  }, [sb, q, page, archived]);

  return (
    <>
      <div className="head">
        <div><h1>Pacientes</h1><div className="sub">{count} {archived ? "arquivados" : "cadastrados"}</div></div>
        <button className="btn coral" onClick={() => setCreating(true)}>+ Novo paciente</button>
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        <input className="grow" placeholder="Buscar por nome, CPF, telefone ou e-mail" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} aria-label="Buscar" />
        <label className="chk" style={{ margin: 0 }}><input type="checkbox" checked={archived} onChange={(e) => { setArchived(e.target.checked); setPage(0); }} /> Arquivados</label>
      </div>
      <div className="scroll">
        <table className="stack">
          <thead><tr><th>Nome</th><th>Idade</th><th>Telefone</th><th>Convênio</th><th>Última visita</th><th>Alertas</th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className="click" onClick={() => router.push(`/pacientes/${p.id}`)}>
                <td data-l="Nome"><Link href={`/pacientes/${p.id}`} onClick={(e) => e.stopPropagation()}><b>{p.name}</b></Link></td>
                <td data-l="Idade">{age(p.birth_date) ?? "—"}</td>
                <td data-l="Telefone" className="nowrap">{p.phone || "—"}</td>
                <td data-l="Convênio">{p.insurance || "—"}</td>
                <td data-l="Última visita" className="nowrap">{fmtDate(p.last_visit)}</td>
                <td data-l="Alertas">{p.alerts ? <span className="chip off">{p.alerts.length > 40 ? p.alerts.slice(0, 40) + "…" : p.alerts}</span> : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.length === 0 && <div className="empty">{q ? "Nenhum paciente encontrado." : "Cadastre o primeiro paciente."}</div>}
      {count > PAGE && (
        <div className="row" style={{ justifyContent: "center", marginTop: 14 }}>
          <button className="btn ghost sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
          <span className="small">Página {page + 1} de {Math.ceil(count / PAGE)}</span>
          <button className="btn ghost sm" disabled={(page + 1) * PAGE >= count} onClick={() => setPage(page + 1)}>Próxima</button>
        </div>
      )}
      {creating && <NewPatient onClose={() => setCreating(false)} onCreated={(id) => router.push(`/pacientes/${id}`)} clinicId={clinic.id} toast={toast} />}
    </>
  );
}

function NewPatient({ onClose, onCreated, clinicId, toast }: { onClose: () => void; onCreated: (id: string) => void; clinicId: string; toast: (m: string) => void }) {
  const { sb } = useClinic();
  const [f, setF] = useState({ name: "", phone: "", birth_date: "", cpf: "", email: "", insurance: "Particular" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    if (f.name.trim().length < 3) { toast("Informe o nome"); return; }
    const { data, error } = await sb.from("patients").insert({ clinic_id: clinicId, ...f, birth_date: f.birth_date || null }).select("id").single();
    if (error) { toast("Erro: " + error.message); return; }
    onCreated(data.id);
  };
  return (
    <Modal title="Novo paciente" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn" onClick={save}>Cadastrar</button></>}>
      <label className="f">Nome completo<input value={f.name} onChange={set("name")} autoFocus /></label>
      <div className="g2">
        <label className="f">Celular (WhatsApp)<input type="tel" value={f.phone} onChange={set("phone")} placeholder="(11) 99999-9999" /></label>
        <label className="f">Nascimento<input type="date" value={f.birth_date} onChange={set("birth_date")} /></label>
        <label className="f">CPF<input value={f.cpf} onChange={set("cpf")} inputMode="numeric" /></label>
        <label className="f">E-mail<input type="email" value={f.email} onChange={set("email")} /></label>
      </div>
      <label className="f">Convênio<input value={f.insurance} onChange={set("insurance")} /></label>
    </Modal>
  );
}

"use client";
import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useClinic } from "@/components/ClinicProvider";
import { AppointmentModal, type ApptDraft } from "@/components/AppointmentModal";
import type { Patient } from "@/lib/types";
import { age, fmtDate, ymd } from "@/lib/format";
import { waLink } from "@/lib/messages";
import { DadosTab } from "./DadosTab";
import { AnamneseTab } from "./AnamneseTab";
import { OdontogramaTab } from "./OdontogramaTab";
import { ProntuarioTab } from "./ProntuarioTab";
import { OrcamentosTab } from "./OrcamentosTab";
import { ReceitasTab } from "./ReceitasTab";
import { HistoricoTab } from "./HistoricoTab";

const TABS = [
  ["prontuario", "Prontuário"], ["anamnese", "Anamnese"], ["odontograma", "Odontograma"], ["orcamentos", "Orçamentos"],
  ["receitas", "Receitas e atestados"], ["historico", "Consultas e pagamentos"], ["dados", "Dados cadastrais"],
] as const;
type Tab = (typeof TABS)[number][0];

export default function PacientePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { sb, clinic } = useClinic();
  const router = useRouter();
  const [p, setP] = useState<Patient | null>(null);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<Tab>("prontuario");
  const [appt, setAppt] = useState<ApptDraft | null>(null);

  const load = useCallback(async () => {
    const { data } = await sb.from("patients").select("*").eq("id", id).maybeSingle();
    if (!data) setMissing(true); else setP(data as Patient);
  }, [sb, id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const h = location.hash.slice(1) as Tab;
    if (TABS.some(([k]) => k === h)) setTab(h);
  }, []);
  const go = (t: Tab) => { setTab(t); history.replaceState(null, "", "#" + t); };

  if (missing) return <div className="empty">Paciente não encontrado. <Link href="/pacientes">Voltar</Link></div>;
  if (!p) return <div className="empty">Carregando…</div>;
  const a = age(p.birth_date);

  return (
    <>
      <div className="head">
        <div>
          <div className="small"><Link href="/pacientes">Pacientes</Link></div>
          <h1>{p.name}</h1>
          <div className="sub">
            {[a != null ? `${a} anos` : null, p.phone, p.insurance, p.last_visit ? `última visita ${fmtDate(p.last_visit)}` : "sem visitas registradas"].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div className="row">
          {p.phone && <a className="btn wa" target="_blank" rel="noreferrer" href={waLink(p.phone, `Olá ${p.name.split(" ")[0]}! Aqui é da ${clinic.name}.`)}>WhatsApp</a>}
          <button className="btn coral" onClick={() => setAppt({ patient: { id: p.id, name: p.name, phone: p.phone }, date: ymd(new Date()), time: "09:00", duration: clinic.settings.slot_minutes || 30 })}>Agendar</button>
        </div>
      </div>
      {p.alerts && <div className="err"><b>Alertas de saúde:</b> {p.alerts}</div>}
      <div className="tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => go(k)}>{l}</button>)}
      </div>
      {tab === "dados" && <DadosTab p={p} onSaved={load} onArchived={() => router.push("/pacientes")} />}
      {tab === "anamnese" && <AnamneseTab p={p} onAlerts={load} />}
      {tab === "odontograma" && <OdontogramaTab p={p} />}
      {tab === "prontuario" && <ProntuarioTab p={p} />}
      {tab === "orcamentos" && <OrcamentosTab p={p} />}
      {tab === "receitas" && <ReceitasTab p={p} />}
      {tab === "historico" && <HistoricoTab p={p} />}
      {appt && <AppointmentModal draft={appt} onClose={() => setAppt(null)} onSaved={() => {}} />}
    </>
  );
}

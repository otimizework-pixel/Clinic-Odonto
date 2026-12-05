"use client";
import { useMemo, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { BudgetEditor } from "../pacientes/[id]/OrcamentosTab";
import { SmileSimulator } from "./SmileSimulator";
import { brl } from "@/lib/format";
import { waLink } from "@/lib/messages";
import type { Procedure } from "@/lib/types";

type Kind = "ortodontia" | "implantes" | "estetica" | "harmonizacao";
interface Item { description: string; qty: number; unit: number; procedure_id: string | null }
interface Step { when: string; what: string }

const KINDS: [Kind, string][] = [["ortodontia", "Ortodontia"], ["implantes", "Implantes e protocolos"], ["estetica", "Estética dental"], ["harmonizacao", "Harmonização orofacial"]];

/** Busca o preço no catálogo da clínica pelo começo do nome; usa o padrão se não achar. */
function priceOf(procs: Procedure[], name: string, fallback: number) {
  const p = procs.find((x) => x.active && x.name.toLowerCase().startsWith(name.toLowerCase()));
  return { unit: p ? p.price : fallback, id: p?.id ?? null, name: p?.name ?? name };
}

export default function SimuladorPage() {
  const { procedures, clinic, sb, toast } = useClinic();
  const [kind, setKind] = useState<Kind>("ortodontia");
  const [view, setView] = useState<"plano" | "visual">("plano");
  // ortodontia
  const [orto, setOrto] = useState({ tipo: "metalico", meses: 24 });
  // implantes
  const [imp, setImp] = useState({ unitarios: 1, protSup: false, protInf: false });
  // estética
  const [est, setEst] = useState({ lentes: 0, facetas: 0, clareamento: "nenhum" });
  // harmonização
  const [hof, setHof] = useState({ toxina: 0, labios: 0, mento: 0, mandibula: 0, olheiras: 0, bio: 0 });
  // pagamento
  const [avista, setAvista] = useState(10);
  const [parcelas, setParcelas] = useState(10);
  const [juros, setJuros] = useState(0);
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [budget, setBudget] = useState(false);
  const [explic, setExplic] = useState("");
  const [busy, setBusy] = useState(false);

  const { items, steps, title } = useMemo(() => {
    const it: Item[] = []; const st: Step[] = [];
    const add = (name: string, fb: number, qty: number, label?: string) => {
      if (qty <= 0) return;
      const p = priceOf(procedures, name, fb);
      it.push({ description: label ?? p.name, qty, unit: p.unit, procedure_id: p.id });
    };
    let t = "";
    if (kind === "ortodontia") {
      t = "Tratamento ortodôntico";
      add("Avaliação", 0, 1);
      if (orto.tipo === "alinhadores") {
        add("Alinhadores transparentes", 9000, 1);
        st.push({ when: "Mês 0", what: "Escaneamento digital e planejamento virtual" }, { when: "Mês 1", what: "Entrega dos primeiros alinhadores" },
          { when: `A cada 6–8 semanas`, what: "Consultas de acompanhamento e novos alinhadores" }, { when: `Mês ${orto.meses}`, what: "Fim da fase ativa e contenção" });
      } else {
        add(orto.tipo === "estetico" ? "Aparelho fixo estético" : "Aparelho fixo metálico", orto.tipo === "estetico" ? 1500 : 600, 1);
        add("Manutenção ortodôntica", 200, orto.meses, `Manutenção ortodôntica mensal × ${orto.meses}`);
        st.push({ when: "Mês 0", what: "Documentação ortodôntica e instalação do aparelho" }, { when: "Mensal", what: "Manutenção e ativação" },
          { when: `Mês ${orto.meses}`, what: "Remoção do aparelho e instalação da contenção" });
      }
    } else if (kind === "implantes") {
      t = "Reabilitação com implantes";
      add("Implante unitário", 3500, imp.unitarios);
      add("Coroa de porcelana", 1800, imp.unitarios, "Coroa sobre implante");
      const arcos = (imp.protSup ? 1 : 0) + (imp.protInf ? 1 : 0);
      add("Protocolo sobre implantes", 25000, arcos, `Protocolo sobre implantes (${[imp.protSup && "superior", imp.protInf && "inferior"].filter(Boolean).join(" e ")})`);
      st.push({ when: "Semana 0", what: "Tomografia, planejamento e exames" }, { when: "Semana 2", what: "Cirurgia de instalação dos implantes" });
      if (arcos) st.push({ when: "Até 72 h", what: "Prótese provisória fixa (carga imediata, quando indicada)" });
      st.push({ when: "3 a 6 meses", what: "Osseointegração" }, { when: "Após integração", what: "Moldagem e instalação da prótese definitiva" });
    } else if (kind === "estetica") {
      t = "Estética do sorriso";
      if (est.clareamento === "consultorio" || est.clareamento === "combinado") add("Clareamento em consultório", 1200, 1);
      if (est.clareamento === "caseiro" || est.clareamento === "combinado") add("Clareamento caseiro", 800, 1);
      add("Lente de contato dental", 1800, est.lentes, `Lentes de contato dental × ${est.lentes} dentes`);
      add("Faceta em resina", 600, est.facetas, `Facetas em resina × ${est.facetas} dentes`);
      if (est.clareamento !== "nenhum") st.push({ when: "Semanas 1–3", what: "Clareamento" + (est.lentes || est.facetas ? " (antes das lentes/facetas, para definir a cor)" : "") });
      if (est.lentes) st.push({ when: "Etapa 2", what: "Ensaio estético (mock-up) e aprovação do desenho" }, { when: "Etapa 3", what: "Preparo mínimo e moldagem" }, { when: "≈ 2 semanas depois", what: "Cimentação das lentes" });
      if (est.facetas) st.push({ when: "1 a 2 sessões", what: "Facetas em resina pela técnica direta" });
    } else {
      t = "Harmonização orofacial";
      add("Toxina botulínica", 700, hof.toxina, `Toxina botulínica × ${hof.toxina} região(ões)`);
      const ml = hof.labios + hof.mento + hof.mandibula + hof.olheiras;
      add("Preenchimento com ácido hialurônico", 1300, ml, `Ácido hialurônico × ${ml} ml (lábios ${hof.labios}, mento ${hof.mento}, mandíbula ${hof.mandibula}, olheiras ${hof.olheiras})`);
      add("Bioestimulador de colágeno", 2200, hof.bio, `Bioestimulador × ${hof.bio} sessão(ões)`);
      st.push({ when: "Dia 0", what: "Avaliação facial, fotos e aplicação" });
      if (hof.toxina) st.push({ when: "15 dias", what: "Retorno para avaliar a toxina e retoque se necessário" });
      if (hof.bio > 1) st.push({ when: "A cada 30–45 dias", what: "Sessões de bioestimulador" });
      st.push({ when: "4 a 6 meses", what: "Manutenção da toxina; preenchimentos duram em média 9 a 18 meses" });
    }
    return { items: it, steps: st, title: t };
  }, [kind, orto, imp, est, hof, procedures]);

  const total = items.reduce((s, i) => s + i.qty * i.unit, 0);
  const vista = total * (1 - avista / 100);
  const pmt = juros > 0 ? (total * (juros / 100)) / (1 - Math.pow(1 + juros / 100, -parcelas)) : total / parcelas;

  const summary = () => `${title} — ${clinic.name}\n\n${items.map((i) => `• ${i.description}: ${brl(i.qty * i.unit)}`).join("\n")}\n\nTotal: ${brl(total)}\nÀ vista (${avista}% de desconto): ${brl(vista)}\nOu ${parcelas}x de ${brl(pmt)}\n\nEtapas:\n${steps.map((s) => `• ${s.when}: ${s.what}`).join("\n")}\n\nSimulação sujeita à avaliação clínica.`;

  const explain = async () => {
    setBusy(true); setExplic("");
    const r = await fetch("/api/ia/chat", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ incluirDados: false, messages: [{ role: "user", content: `Escreva uma explicação curta e acolhedora (até 180 palavras), para enviar ao paciente pelo WhatsApp, sobre este plano: o que é cada etapa, cuidados e benefícios, sem prometer resultados. Não repita os valores.\n\n${summary()}` }] }),
    });
    if (!r.ok || !r.body) { toast((await r.json().catch(() => ({}))).error ?? "Falha na IA"); setBusy(false); return; }
    const rd = r.body.getReader(); const dec = new TextDecoder();
    for (;;) { const { done, value } = await rd.read(); if (done) break; setExplic((x) => x + dec.decode(value, { stream: true })); }
    setBusy(false);
  };
  const saveSim = async () => {
    await sb.from("simulations").insert({ clinic_id: clinic.id, patient_id: patient?.id ?? null, kind, params: { orto, imp, est, hof, avista, parcelas, juros }, total });
    setBudget(true);
  };
  const num = (v: number, set: (n: number) => void, min = 0, max = 99) => (
    <input type="number" min={min} max={max} value={v} onChange={(e) => set(Math.max(min, Math.min(max, Number(e.target.value) || 0)))} />
  );

  return (
    <>
      <div className="head">
        <div><h1>Simulador de tratamentos</h1><div className="sub">Valores do seu catálogo de procedimentos, prazos típicos e simulação visual do sorriso</div></div>
        <div className="tabs" role="tablist" style={{ marginBottom: 0, border: 0 }}>
          <button role="tab" aria-selected={view === "plano"} onClick={() => setView("plano")}>Plano e valores</button>
          <button role="tab" aria-selected={view === "visual"} onClick={() => setView("visual")}>Simulação visual</button>
        </div>
      </div>
      {view === "visual" ? <SmileSimulator /> : (
        <div className="cols">
          <div>
            <div className="row" style={{ marginBottom: 14 }} role="radiogroup" aria-label="Tipo de tratamento">
              {KINDS.map(([k, l]) => <button key={k} role="radio" aria-checked={kind === k} className={"btn " + (kind === k ? "" : "ghost")} onClick={() => setKind(k)}>{l}</button>)}
            </div>
            <div className="card">
              {kind === "ortodontia" && <>
                <label className="f">Tipo de aparelho
                  <select value={orto.tipo} onChange={(e) => setOrto({ ...orto, tipo: e.target.value })}>
                    <option value="metalico">Fixo metálico</option><option value="estetico">Fixo estético (safira/porcelana)</option><option value="alinhadores">Alinhadores transparentes</option>
                  </select>
                </label>
                <label className="f">Duração estimada: <b>{orto.meses} meses</b>
                  <input type="range" min={6} max={36} value={orto.meses} onChange={(e) => setOrto({ ...orto, meses: Number(e.target.value) })} style={{ padding: 0 }} />
                </label>
              </>}
              {kind === "implantes" && <>
                <label className="f">Implantes unitários (com coroa){num(imp.unitarios, (n) => setImp({ ...imp, unitarios: n }), 0, 16)}</label>
                <label className="chk"><input type="checkbox" checked={imp.protSup} onChange={(e) => setImp({ ...imp, protSup: e.target.checked })} /> Protocolo superior (arcada completa)</label>
                <label className="chk"><input type="checkbox" checked={imp.protInf} onChange={(e) => setImp({ ...imp, protInf: e.target.checked })} /> Protocolo inferior (arcada completa)</label>
              </>}
              {kind === "estetica" && <>
                <label className="f">Clareamento
                  <select value={est.clareamento} onChange={(e) => setEst({ ...est, clareamento: e.target.value })}>
                    <option value="nenhum">Sem clareamento</option><option value="consultorio">Em consultório</option><option value="caseiro">Caseiro (moldeiras)</option><option value="combinado">Combinado</option>
                  </select>
                </label>
                <div className="g2">
                  <label className="f">Lentes de contato (dentes){num(est.lentes, (n) => setEst({ ...est, lentes: n }), 0, 20)}</label>
                  <label className="f">Facetas em resina (dentes){num(est.facetas, (n) => setEst({ ...est, facetas: n }), 0, 20)}</label>
                </div>
              </>}
              {kind === "harmonizacao" && (
                <div className="g2">
                  <label className="f">Toxina botulínica (regiões){num(hof.toxina, (n) => setHof({ ...hof, toxina: n }), 0, 10)}</label>
                  <label className="f">Bioestimulador (sessões){num(hof.bio, (n) => setHof({ ...hof, bio: n }), 0, 6)}</label>
                  <label className="f">Preenchimento labial (ml){num(hof.labios, (n) => setHof({ ...hof, labios: n }), 0, 4)}</label>
                  <label className="f">Mento (ml){num(hof.mento, (n) => setHof({ ...hof, mento: n }), 0, 4)}</label>
                  <label className="f">Mandíbula (ml){num(hof.mandibula, (n) => setHof({ ...hof, mandibula: n }), 0, 8)}</label>
                  <label className="f">Olheiras (ml){num(hof.olheiras, (n) => setHof({ ...hof, olheiras: n }), 0, 2)}</label>
                </div>
              )}
            </div>
            <div className="card">
              <h2>Cronograma previsto</h2>
              {steps.length === 0 ? <p className="mute">Escolha os procedimentos.</p> : (
                <ol style={{ margin: 0, paddingLeft: 0, listStyle: "none" }}>
                  {steps.map((s, i) => (
                    <li key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0,9em) minmax(0,1fr)", gap: 12, padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                      <b>{s.when}</b><span>{s.what}</span>
                    </li>
                  ))}
                </ol>
              )}
              <p className="small mute" style={{ marginTop: 8 }}>Prazos típicos; o plano real depende da avaliação clínica.</p>
            </div>
            {explic && <div className="card"><h2>Explicação para o paciente</h2><p style={{ whiteSpace: "pre-wrap" }}>{explic}</p></div>}
          </div>
          <div className="card" style={{ position: "sticky", top: 16 }}>
            <h2>{title}</h2>
            <table><tbody>
              {items.map((i, k) => <tr key={k}><td className="small">{i.description}</td><td className="num small">{brl(i.qty * i.unit)}</td></tr>)}
            </tbody></table>
            <div style={{ fontSize: 30, fontWeight: 800, margin: "12px 0 4px" }}>{brl(total)}</div>
            <div className="g3">
              <label className="f">Desc. à vista %<input type="number" min={0} max={50} value={avista} onChange={(e) => setAvista(Number(e.target.value))} /></label>
              <label className="f">Parcelas<input type="number" min={1} max={48} value={parcelas} onChange={(e) => setParcelas(Math.max(1, Number(e.target.value)))} /></label>
              <label className="f">Juros % a.m.<input type="number" min={0} max={10} step="0.1" value={juros} onChange={(e) => setJuros(Number(e.target.value))} /></label>
            </div>
            <p><b>À vista:</b> {brl(vista)}<br /><b>Parcelado:</b> {parcelas}x de {brl(pmt)}{juros > 0 && <span className="small mute"> (total {brl(pmt * parcelas)})</span>}</p>
            <label className="f">Paciente</label>
            <PatientPicker value={patient} onChange={setPatient} allowNew />
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn" disabled={!patient || !items.length} onClick={saveSim}>Gerar orçamento</button>
              {patient?.phone && <a className="btn wa" target="_blank" rel="noreferrer" href={waLink(patient.phone, summary() + (explic ? "\n\n" + explic : ""))}>Enviar por WhatsApp</a>}
              <button className="btn mint" onClick={explain} disabled={busy || !items.length}>{busy ? "Escrevendo…" : "Explicar com IA"}</button>
            </div>
          </div>
        </div>
      )}
      {budget && patient && (
        <BudgetEditor p={patient} budget={null} onClose={() => setBudget(false)} onSaved={() => toast("Orçamento criado na ficha do paciente")}
          initial={{ title, installments: parcelas, notes: `Gerado pelo simulador. Etapas: ${steps.map((s) => s.what).join("; ")}.`,
            items: items.flatMap((i) => (i.description.startsWith("Manutenção") ? [{ procedure_id: i.procedure_id, description: i.description, tooth: "", price: i.qty * i.unit }]
              : Array.from({ length: i.description.includes("×") ? 1 : i.qty }, () => ({ procedure_id: i.procedure_id, description: i.description, tooth: "", price: i.description.includes("×") ? i.qty * i.unit : i.unit })))) }} />
      )}
    </>
  );
}

"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { Modal } from "@/components/Modal";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { FlowChart, downloadCsv } from "@/components/Charts";
import type { Transaction } from "@/lib/types";
import { brl, fmtDate, pad, parseYmd, ymd } from "@/lib/format";

const CAT_REC = ["Tratamentos", "Convênios", "Estética", "Outras receitas"];
const CAT_DES = ["Materiais", "Laboratório protético", "Aluguel", "Salários e pró-labore", "Impostos", "Marketing", "Energia, água e internet", "Equipamentos e manutenção", "Outras despesas"];
const METHODS = ["pix", "dinheiro", "cartão de crédito", "cartão de débito", "boleto", "transferência", "convênio"];

type View = "fluxo" | "receber" | "pagar";

export default function FinanceiroPage() {
  const { sb, clinic, canFinance, toast } = useClinic();
  const [month, setMonth] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; });
  const [view, setView] = useState<View>("fluxo");
  const [tx, setTx] = useState<Transaction[]>([]);
  const [overdue, setOverdue] = useState<Transaction[]>([]);
  const [edit, setEdit] = useState<Partial<Transaction> | null>(null);
  const [payFor, setPayFor] = useState<Transaction | null>(null);

  const range = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    return { s: ymd(new Date(y, m - 1, 1)), e: ymd(new Date(y, m, 0)), days: new Date(y, m, 0).getDate() };
  }, [month]);

  const load = useCallback(async () => {
    if (!canFinance) return;
    const { data } = await sb.from("transactions").select("*, patients(name)").gte("due_date", range.s).lte("due_date", range.e).order("due_date");
    setTx((data as Transaction[]) ?? []);
    const { data: od } = await sb.from("transactions").select("*, patients(name)").is("paid_at", null).lt("due_date", ymd(new Date())).order("due_date").limit(200);
    setOverdue((od as Transaction[]) ?? []);
  }, [sb, range, canFinance]);
  useEffect(() => { load(); }, [load]);

  if (!canFinance) return <div className="empty">O financeiro é restrito a administradores e à equipe financeira.</div>;

  const sum = (f: (t: Transaction) => boolean) => tx.filter(f).reduce((s, t) => s + Number(t.amount), 0);
  const recebido = sum((t) => t.type === "receita" && !!t.paid_at);
  const pago = sum((t) => t.type === "despesa" && !!t.paid_at);
  const aReceber = sum((t) => t.type === "receita" && !t.paid_at);
  const aPagar = sum((t) => t.type === "despesa" && !t.paid_at);
  const atrasado = overdue.filter((t) => t.type === "receita").reduce((s, t) => s + Number(t.amount), 0);

  // fluxo diário (regime de caixa: data do pagamento)
  const days = Array.from({ length: range.days }, (_, i) => i + 1);
  const byDay = (type: "receita" | "despesa") => days.map((d) => tx.filter((t) => t.type === type && t.paid_at && parseYmd(t.paid_at).getDate() === d && t.paid_at.startsWith(month)).reduce((s, t) => s + Number(t.amount), 0));
  const ins = byDay("receita"), outs = byDay("despesa");
  let acc = 0; const bal = days.map((_, i) => (acc += ins[i] - outs[i]));

  const shown = view === "receber" ? tx.filter((t) => t.type === "receita") : view === "pagar" ? tx.filter((t) => t.type === "despesa") : tx;
  const shift = (n: number) => { const [y, m] = month.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); setMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); };
  const undo = async (t: Transaction) => { await sb.from("transactions").update({ paid_at: null }).eq("id", t.id); load(); };
  const remove = async (t: Transaction) => { const { error } = await sb.from("transactions").delete().eq("id", t.id); if (error) toast(error.message); else load(); };
  const csv = () => downloadCsv(`financeiro-${month}.csv`, ["Vencimento", "Pagamento", "Tipo", "Categoria", "Descrição", "Paciente", "Parcela", "Forma", "Valor"],
    tx.map((t) => [fmtDate(t.due_date), t.paid_at ? fmtDate(t.paid_at) : "", t.type, t.category, t.description, t.patients?.name ?? "", t.installment ?? "", t.method ?? "", Number(t.amount).toFixed(2).replace(".", ",")]));

  return (
    <>
      <div className="head">
        <div><h1>Financeiro</h1><div className="sub">Saldo do mês {brl(recebido - pago)} · {clinic.name}</div></div>
        <div className="row">
          <button className="btn ghost" onClick={csv}>Exportar CSV</button>
          <button className="btn ghost" onClick={() => setEdit({ type: "despesa", category: CAT_DES[0], due_date: ymd(new Date()) })}>+ Despesa</button>
          <button className="btn coral" onClick={() => setEdit({ type: "receita", category: CAT_REC[0], due_date: ymd(new Date()) })}>+ Receita</button>
        </div>
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        <button className="btn ghost sm" onClick={() => shift(-1)} aria-label="Mês anterior">‹</button>
        <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} style={{ width: "auto" }} />
        <button className="btn ghost sm" onClick={() => shift(1)} aria-label="Próximo mês">›</button>
      </div>
      <div className="kpis">
        <div className="kpi"><b className="up">{brl(recebido)}</b><span>Recebido</span><small>{brl(aReceber)} a receber</small></div>
        <div className="kpi"><b className="down">{brl(pago)}</b><span>Pago</span><small>{brl(aPagar)} a pagar</small></div>
        <div className="kpi"><b>{brl(recebido - pago)}</b><span>Saldo do mês</span><small>Previsto {brl(recebido + aReceber - pago - aPagar)}</small></div>
        <div className="kpi"><b className={atrasado ? "down" : ""}>{brl(atrasado)}</b><span>Recebimentos atrasados</span><small>{overdue.filter((t) => t.type === "receita").length} parcela(s)</small></div>
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <h2>Fluxo de caixa diário</h2>
        <FlowChart labels={days.map(String)} a={ins} b={outs} line={bal} aLabel="Entradas" bLabel="Saídas" lineLabel="Saldo acumulado" />
      </div>
      <div className="tabs" role="tablist">
        {([["fluxo", "Todos os lançamentos"], ["receber", "Contas a receber"], ["pagar", "Contas a pagar"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)}>{l}</button>
        ))}
      </div>
      {overdue.length > 0 && view !== "pagar" && (
        <div className="alert">{overdue.length} lançamento(s) vencido(s) e não pago(s) antes deste mês ou hoje. <button className="btn ghost sm" onClick={() => setView("receber")}>Ver contas a receber</button></div>
      )}
      <div className="scroll">
        <table className="stack">
          <thead><tr><th>Vencimento</th><th>Descrição</th><th>Categoria</th><th className="num">Valor</th><th>Situação</th><th /></tr></thead>
          <tbody>
            {(view === "receber" ? [...overdue.filter((o) => o.type === "receita" && !shown.some((s) => s.id === o.id)), ...shown] : shown).map((t) => (
              <tr key={t.id}>
                <td data-l="Vencimento" className="nowrap">{fmtDate(t.due_date)}</td>
                <td data-l="Descrição">{t.description}{t.installment && <span className="mute"> ({t.installment})</span>}{t.patients?.name && <div className="small">{t.patient_id ? <Link href={`/pacientes/${t.patient_id}`}>{t.patients.name}</Link> : t.patients.name}</div>}</td>
                <td data-l="Categoria">{t.category}</td>
                <td data-l="Valor" className={"num " + (t.type === "receita" ? "up" : "down")}>{t.type === "despesa" ? "− " : ""}{brl(t.amount)}</td>
                <td data-l="Situação">
                  {t.paid_at ? <span className="chip on">pago {fmtDate(t.paid_at)}</span>
                    : <span className={"chip " + (t.due_date < ymd(new Date()) ? "off" : "st-agendado")}>{t.due_date < ymd(new Date()) ? "vencido" : "em aberto"}</span>}
                </td>
                <td data-l="" className="nowrap">
                  {t.paid_at ? <button className="btn ghost sm" onClick={() => undo(t)}>Desfazer</button> : <button className="btn sm" onClick={() => setPayFor(t)}>{t.type === "receita" ? "Receber" : "Pagar"}</button>}
                  <button className="btn ghost sm" onClick={() => setEdit(t)} style={{ marginLeft: 4 }}>Editar</button>
                  <button className="btn danger sm" onClick={() => remove(t)} style={{ marginLeft: 4 }} aria-label="Excluir">✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length === 0 && <div className="empty">Nenhum lançamento neste mês.</div>}
      {edit && <TxModal t={edit} onClose={() => setEdit(null)} onSaved={load} />}
      {payFor && <PayModal t={payFor} onClose={() => setPayFor(null)} onSaved={load} />}
    </>
  );
}

function PayModal({ t, onClose, onSaved }: { t: Transaction; onClose: () => void; onSaved: () => void }) {
  const { sb, toast } = useClinic();
  const [date, setDate] = useState(ymd(new Date()));
  const [method, setMethod] = useState(t.method ?? "pix");
  const [amount, setAmount] = useState(Number(t.amount));
  const go = async () => {
    const { error } = await sb.from("transactions").update({ paid_at: date, method, amount }).eq("id", t.id);
    if (error) { toast(error.message); return; }
    toast("Baixa registrada"); onSaved(); onClose();
  };
  return (
    <Modal title={t.type === "receita" ? "Registrar recebimento" : "Registrar pagamento"} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn" onClick={go}>Confirmar</button></>}>
      <p><b>{t.description}</b>{t.patients?.name ? ` · ${t.patients.name}` : ""}</p>
      <div className="g3">
        <label className="f">Data<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="f">Forma<select value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label className="f">Valor (R$)<input type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(Number(e.target.value))} /></label>
      </div>
    </Modal>
  );
}

function TxModal({ t, onClose, onSaved }: { t: Partial<Transaction>; onClose: () => void; onSaved: () => void }) {
  const { sb, clinic, toast } = useClinic();
  const [f, setF] = useState({
    type: t.type ?? "receita", category: t.category ?? "", description: t.description ?? "", amount: Number(t.amount ?? 0),
    due_date: t.due_date ?? ymd(new Date()), paid: !!t.paid_at, method: t.method ?? "pix", repeat: 1,
  });
  const [patient, setPatient] = useState<PickedPatient | null>(t.patient_id ? { id: t.patient_id, name: t.patients?.name ?? "", phone: null } : null);
  const cats = f.type === "receita" ? CAT_REC : CAT_DES;
  const save = async () => {
    if (!f.description.trim() || f.amount <= 0) { toast("Preencha descrição e valor"); return; }
    const base = { clinic_id: clinic.id, type: f.type, category: f.category || cats[0], description: f.description, amount: f.amount, method: f.method, patient_id: patient?.id ?? null };
    if (t.id) {
      const { error } = await sb.from("transactions").update({ ...base, due_date: f.due_date, paid_at: f.paid ? (t.paid_at ?? ymd(new Date())) : null }).eq("id", t.id);
      if (error) { toast(error.message); return; }
    } else {
      const rows = Array.from({ length: f.repeat }, (_, i) => {
        const d = parseYmd(f.due_date); d.setMonth(d.getMonth() + i);
        return { ...base, due_date: ymd(d), paid_at: f.paid && i === 0 ? ymd(new Date()) : null, installment: f.repeat > 1 ? `${i + 1}/${f.repeat}` : null };
      });
      const { error } = await sb.from("transactions").insert(rows);
      if (error) { toast(error.message); return; }
    }
    toast("Lançamento salvo"); onSaved(); onClose();
  };
  return (
    <Modal title={(t.id ? "Editar " : "Nova ") + (f.type === "receita" ? "receita" : "despesa")} onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn" onClick={save}>Salvar</button></>}>
      <label className="f">Descrição<input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} autoFocus /></label>
      <div className="g2">
        <label className="f">Valor (R$)<input type="number" min={0} step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} /></label>
        <label className="f">Categoria<select value={f.category || cats[0]} onChange={(e) => setF({ ...f, category: e.target.value })}>{cats.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="f">Vencimento<input type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></label>
        <label className="f">Forma<select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>
        {!t.id && <label className="f">Repetir por (meses)<input type="number" min={1} max={36} value={f.repeat} onChange={(e) => setF({ ...f, repeat: Math.max(1, Math.min(36, Number(e.target.value))) })} /></label>}
      </div>
      <label className="chk"><input type="checkbox" checked={f.paid} onChange={(e) => setF({ ...f, paid: e.target.checked })} /> Já está pago</label>
      {f.type === "receita" && <><label className="f">Paciente (opcional)</label><PatientPicker value={patient} onChange={setPatient} /></>}
    </Modal>
  );
}

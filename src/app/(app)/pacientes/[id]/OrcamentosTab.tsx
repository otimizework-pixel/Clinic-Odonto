"use client";
import { useCallback, useEffect, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { Modal } from "@/components/Modal";
import { VoiceButton } from "@/components/VoiceButton";
import type { Budget, BudgetItem, Patient } from "@/lib/types";
import { estruturar } from "@/lib/ditado";
import { brl, fmtDate, ymd } from "@/lib/format";
import { waLink } from "@/lib/messages";

const ST: Record<Budget["status"], string> = { aberto: "Em aberto", aprovado: "Aprovado", recusado: "Recusado", concluido: "Concluído" };
const stClass: Record<Budget["status"], string> = { aberto: "st-agendado", aprovado: "st-confirmado", recusado: "st-faltou", concluido: "st-atendido" };
export const budgetTotal = (b: Budget) => Math.max(0, (b.budget_items ?? []).reduce((s, i) => s + Number(i.price), 0) - Number(b.discount));

export function OrcamentosTab({ p }: { p: Patient }) {
  const { sb, clinic, toast } = useClinic();
  const [list, setList] = useState<Budget[]>([]);
  const [edit, setEdit] = useState<Budget | "new" | null>(null);
  const [approve, setApprove] = useState<Budget | null>(null);

  const load = useCallback(async () => {
    const { data } = await sb.from("budgets").select("*, budget_items(*)").eq("patient_id", p.id).order("created_at", { ascending: false });
    setList((data as Budget[]) ?? []);
  }, [sb, p.id]);
  useEffect(() => { load(); }, [load]);

  const toggleDone = async (b: Budget, it: BudgetItem) => {
    await sb.from("budget_items").update({ done: !it.done, done_at: !it.done ? new Date().toISOString() : null }).eq("id", it.id);
    const allDone = (b.budget_items ?? []).every((x) => (x.id === it.id ? !it.done : x.done));
    if (allDone && b.status === "aprovado") { await sb.from("budgets").update({ status: "concluido" }).eq("id", b.id); toast("Tratamento concluído"); }
    load();
  };
  const refuse = async (b: Budget) => { await sb.from("budgets").update({ status: "recusado" }).eq("id", b.id); load(); };
  const share = (b: Budget) => {
    const lines = (b.budget_items ?? []).map((i) => `• ${i.description}${i.tooth ? ` (dente ${i.tooth})` : ""}: ${brl(i.price)}`).join("\n");
    const t = budgetTotal(b);
    return `Olá ${p.name.split(" ")[0]}! Segue seu orçamento da ${clinic.name}:\n\n${lines}\n${Number(b.discount) ? `Desconto: ${brl(b.discount)}\n` : ""}*Total: ${brl(t)}*${b.installments > 1 ? ` em até ${b.installments}x de ${brl(t / b.installments)}` : ""}\n\nQualquer dúvida, estamos à disposição.`;
  };

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <span className="mute">{list.length} orçamento(s)</span>
        <button className="btn coral" onClick={() => setEdit("new")}>+ Novo orçamento</button>
      </div>
      {list.length === 0 && <div className="empty">Nenhum orçamento. Crie um aqui ou pelo Simulador de tratamentos.</div>}
      {list.map((b) => (
        <div className="card" key={b.id}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div><b>{b.title}</b> <span className={"chip " + stClass[b.status]}>{ST[b.status]}</span><div className="small mute">Criado em {fmtDate(b.created_at)}</div></div>
            <div className="num" style={{ fontSize: 22, fontWeight: 800 }}>{brl(budgetTotal(b))}{b.installments > 1 && <div className="small mute" style={{ fontWeight: 500 }}>{b.installments}x de {brl(budgetTotal(b) / b.installments)}</div>}</div>
          </div>
          <div className="scroll" style={{ marginTop: 10 }}>
            <table>
              <thead><tr><th>Feito</th><th>Procedimento</th><th>Dente</th><th className="num">Valor</th></tr></thead>
              <tbody>
                {(b.budget_items ?? []).map((i) => (
                  <tr key={i.id}>
                    <td><input type="checkbox" checked={i.done} disabled={b.status !== "aprovado" && b.status !== "concluido"} onChange={() => toggleDone(b, i)} aria-label="Realizado" /></td>
                    <td style={{ textDecoration: i.done ? "line-through" : undefined }}>{i.description}</td>
                    <td>{i.tooth || "—"}</td>
                    <td className="num">{brl(i.price)}</td>
                  </tr>
                ))}
                {Number(b.discount) > 0 && <tr><td /><td colSpan={2}>Desconto</td><td className="num">− {brl(b.discount)}</td></tr>}
              </tbody>
            </table>
          </div>
          {b.notes && <p className="small mute" style={{ marginTop: 8 }}>{b.notes}</p>}
          <div className="row" style={{ marginTop: 10 }}>
            {b.status === "aberto" && <>
              <button className="btn" onClick={() => setApprove(b)}>Aprovar</button>
              <button className="btn ghost" onClick={() => setEdit(b)}>Editar</button>
              <button className="btn danger" onClick={() => refuse(b)}>Recusado</button>
            </>}
            {p.phone && <a className="btn wa" target="_blank" rel="noreferrer" href={waLink(p.phone, share(b))}>Enviar pelo WhatsApp</a>}
          </div>
        </div>
      ))}
      {edit && <BudgetEditor p={p} budget={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={load} />}
      {approve && <ApproveModal b={approve} onClose={() => setApprove(null)} onDone={load} />}
    </>
  );
}

function ApproveModal({ b, onClose, onDone }: { b: Budget; onClose: () => void; onDone: () => void }) {
  const { sb, toast } = useClinic();
  const [due, setDue] = useState(ymd(new Date()));
  const [method, setMethod] = useState("pix");
  const go = async () => {
    const { error } = await sb.rpc("approve_budget", { p_budget: b.id, p_first_due: due, p_method: method });
    if (error) { toast("Erro: " + error.message); return; }
    toast(`Aprovado: ${b.installments} parcela(s) lançada(s) no financeiro`); onDone(); onClose();
  };
  return (
    <Modal title="Aprovar orçamento" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn" onClick={go}>Aprovar e lançar</button></>}>
      <p>Total {brl(budgetTotal(b))} em {b.installments} parcela(s). As parcelas entram em Contas a receber.</p>
      <div className="g2">
        <label className="f">1º vencimento<input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
        <label className="f">Forma de pagamento
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            {["pix", "dinheiro", "cartão de crédito", "cartão de débito", "boleto", "convênio"].map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
      </div>
    </Modal>
  );
}

interface Draft { procedure_id: string | null; description: string; tooth: string; price: number }

export function BudgetEditor({ p, budget, onClose, onSaved, initial }: {
  p: { id: string }; budget: Budget | null; onClose: () => void; onSaved: () => void; initial?: { title: string; items: Draft[]; notes?: string; installments?: number };
}) {
  const { sb, clinic, me, procedures, toast } = useClinic();
  const [title, setTitle] = useState(budget?.title ?? initial?.title ?? "Plano de tratamento");
  const [items, setItems] = useState<Draft[]>(budget?.budget_items?.map((i) => ({ procedure_id: i.procedure_id, description: i.description, tooth: i.tooth ?? "", price: Number(i.price) })) ?? initial?.items ?? []);
  const [discount, setDiscount] = useState(Number(budget?.discount ?? 0));
  const [inst, setInst] = useState(budget?.installments ?? initial?.installments ?? 1);
  const [notes, setNotes] = useState(budget?.notes ?? initial?.notes ?? "");
  const [pick, setPick] = useState("");
  const [fala, setFala] = useState("");
  const [busy, setBusy] = useState(false);

  const add = (id: string) => {
    const pr = procedures.find((x) => x.id === id); if (!pr) return;
    setItems([...items, { procedure_id: pr.id, description: pr.name, tooth: "", price: pr.price }]); setPick("");
  };
  const fromVoice = async () => {
    setBusy(true);
    try {
      const r = await estruturar<{ itens: { descricao: string; dente: string | null; quantidade: number }[]; observacoes: string | null }>("orcamento", fala);
      const novos: Draft[] = [];
      for (const it of r.itens) {
        const pr = procedures.find((x) => x.name.toLowerCase() === it.descricao.toLowerCase());
        for (let k = 0; k < Math.max(1, it.quantidade); k++) novos.push({ procedure_id: pr?.id ?? null, description: pr?.name ?? it.descricao, tooth: it.dente ?? "", price: pr?.price ?? 0 });
      }
      setItems([...items, ...novos]); if (r.observacoes) setNotes((n) => (n ? n + "\n" : "") + r.observacoes); setFala("");
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };
  const total = Math.max(0, items.reduce((s, i) => s + i.price, 0) - discount);
  const save = async () => {
    if (!items.length) { toast("Adicione ao menos um procedimento"); return; }
    let id = budget?.id;
    const row = { clinic_id: clinic.id, patient_id: p.id, professional_id: me.id, title, discount, installments: inst, notes: notes || null };
    if (id) {
      const { error } = await sb.from("budgets").update(row).eq("id", id); if (error) { toast(error.message); return; }
      await sb.from("budget_items").delete().eq("budget_id", id);
    } else {
      const { data, error } = await sb.from("budgets").insert(row).select("id").single(); if (error) { toast(error.message); return; }
      id = data.id;
    }
    const { error } = await sb.from("budget_items").insert(items.map((i) => ({ budget_id: id, clinic_id: clinic.id, procedure_id: i.procedure_id, description: i.description, tooth: i.tooth || null, price: i.price })));
    if (error) { toast(error.message); return; }
    toast("Orçamento salvo"); onSaved(); onClose();
  };

  return (
    <Modal title={budget ? "Editar orçamento" : "Novo orçamento"} onClose={onClose} wide
      footer={<><span className="grow" style={{ fontWeight: 800, fontSize: 20 }}>Total {brl(total)}{inst > 1 && <span className="small mute"> · {inst}x de {brl(total / inst)}</span>}</span><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn" onClick={save}>Salvar</button></>}>
      <label className="f">Título<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="row" style={{ marginBottom: 10 }}>
        <select className="grow" value={pick} onChange={(e) => add(e.target.value)} aria-label="Adicionar procedimento">
          <option value="">+ Adicionar procedimento do catálogo…</option>
          {procedures.filter((x) => x.active).map((x) => <option key={x.id} value={x.id}>{x.category} · {x.name} — {brl(x.price)}</option>)}
        </select>
        <button className="btn ghost sm" onClick={() => setItems([...items, { procedure_id: null, description: "", tooth: "", price: 0 }])}>+ Item livre</button>
      </div>
      <div className="card" style={{ padding: 12, marginBottom: 12 }}>
        <div className="row"><VoiceButton onText={(t) => setFala((x) => (x ? x + " " : "") + t)} label="Ditar orçamento" />
          <span className="small mute">Ex.: “restauração nos dentes 36 e 37, canal no 46 e uma limpeza”</span></div>
        {fala && <div className="row" style={{ marginTop: 8 }}><input className="grow" value={fala} onChange={(e) => setFala(e.target.value)} /><button className="btn mint sm" onClick={fromVoice} disabled={busy}>{busy ? "Montando…" : "Montar com IA"}</button></div>}
      </div>
      <div className="scroll">
        <table>
          <thead><tr><th>Procedimento</th><th>Dente</th><th className="num">Valor (R$)</th><th /></tr></thead>
          <tbody>
            {items.map((i, k) => (
              <tr key={k}>
                <td><input value={i.description} onChange={(e) => setItems(items.map((x, j) => (j === k ? { ...x, description: e.target.value } : x)))} /></td>
                <td style={{ width: 90 }}><input value={i.tooth} onChange={(e) => setItems(items.map((x, j) => (j === k ? { ...x, tooth: e.target.value } : x)))} /></td>
                <td style={{ width: 130 }}><input type="number" min={0} step="0.01" value={i.price} onChange={(e) => setItems(items.map((x, j) => (j === k ? { ...x, price: Number(e.target.value) } : x)))} /></td>
                <td><button className="btn ghost sm" onClick={() => setItems(items.filter((_, j) => j !== k))} aria-label="Remover">✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="g3" style={{ marginTop: 12 }}>
        <label className="f">Desconto (R$)<input type="number" min={0} step="0.01" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} /></label>
        <label className="f">Parcelas<input type="number" min={1} max={48} value={inst} onChange={(e) => setInst(Math.min(48, Math.max(1, Number(e.target.value))))} /></label>
      </div>
      <label className="f">Observações<textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
    </Modal>
  );
}

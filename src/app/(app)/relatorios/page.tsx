"use client";
import { useEffect, useMemo, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { FlowChart, HBars, downloadCsv } from "@/components/Charts";
import { brl, pad, ymd } from "@/lib/format";

type Period = "mes" | "mes_anterior" | "trimestre" | "ano" | "12m";
const PERIODS: [Period, string][] = [["mes", "Este mês"], ["mes_anterior", "Mês anterior"], ["trimestre", "Últimos 3 meses"], ["ano", "Este ano"], ["12m", "Últimos 12 meses"]];

function rangeOf(p: Period) {
  const n = new Date(); const y = n.getFullYear(), m = n.getMonth();
  const map: Record<Period, [Date, Date]> = {
    mes: [new Date(y, m, 1), new Date(y, m + 1, 0)],
    mes_anterior: [new Date(y, m - 1, 1), new Date(y, m, 0)],
    trimestre: [new Date(y, m - 2, 1), new Date(y, m + 1, 0)],
    ano: [new Date(y, 0, 1), new Date(y, 11, 31)],
    "12m": [new Date(y, m - 11, 1), new Date(y, m + 1, 0)],
  };
  const [s, e] = map[p];
  return { s, e, sY: ymd(s), eY: ymd(e) };
}

interface Raw {
  appts: { status: string; source: string; professional_id: string | null; procedure: string | null; confirmed_at: string | null; starts_at: string }[];
  newPatients: number;
  tx: { type: string; amount: number; paid_at: string | null; category: string }[];
  budgets: { status: string; created_at: string; budget_items: { price: number }[]; discount: number }[];
  done: { description: string; price: number; budget_id: string; budgets: { professional_id: string | null } | null }[];
}

export default function RelatoriosPage() {
  const { sb, members, canFinance } = useClinic();
  const [period, setPeriod] = useState<Period>("mes");
  const [raw, setRaw] = useState<Raw | null>(null);
  const r = useMemo(() => rangeOf(period), [period]);

  useEffect(() => {
    setRaw(null);
    (async () => {
      const endTs = new Date(r.e); endTs.setDate(endTs.getDate() + 1);
      const [a, p, t, b, d] = await Promise.all([
        sb.from("appointments").select("status, source, professional_id, procedure, confirmed_at, starts_at").gte("starts_at", r.s.toISOString()).lt("starts_at", endTs.toISOString()).limit(20000),
        sb.from("patients").select("id", { count: "exact", head: true }).gte("created_at", r.s.toISOString()).lt("created_at", endTs.toISOString()),
        canFinance ? sb.from("transactions").select("type, amount, paid_at, category").gte("paid_at", r.sY).lte("paid_at", r.eY).limit(20000) : Promise.resolve({ data: [] }),
        sb.from("budgets").select("status, created_at, discount, budget_items(price)").gte("created_at", r.s.toISOString()).lt("created_at", endTs.toISOString()),
        sb.from("budget_items").select("description, price, budget_id, budgets(professional_id)").eq("done", true).gte("done_at", r.s.toISOString()).lt("done_at", endTs.toISOString()).limit(20000),
      ]);
      setRaw({
        appts: (a.data ?? []) as Raw["appts"], newPatients: p.count ?? 0, tx: (t.data ?? []) as Raw["tx"],
        budgets: (b.data ?? []) as Raw["budgets"], done: (d.data ?? []) as unknown as Raw["done"],
      });
    })();
  }, [sb, r, canFinance]);

  if (!raw) return <><Header period={period} setPeriod={setPeriod} /><div className="empty">Calculando…</div></>;

  const A = raw.appts.filter((x) => +new Date(x.starts_at) <= Date.now() || x.status === "atendido");
  const cnt = (s: string) => A.filter((x) => x.status === s).length;
  const atendidos = cnt("atendido"), faltas = cnt("faltou"), cancel = cnt("cancelado");
  const realizadas = atendidos + faltas;
  const noShow = realizadas ? (faltas / realizadas) * 100 : 0;
  const confirmRate = A.length ? (A.filter((x) => x.confirmed_at).length / A.length) * 100 : 0;
  const online = raw.appts.filter((x) => x.source === "online").length;
  const receita = raw.tx.filter((x) => x.type === "receita").reduce((s, x) => s + Number(x.amount), 0);
  const despesa = raw.tx.filter((x) => x.type === "despesa").reduce((s, x) => s + Number(x.amount), 0);
  const ticket = atendidos ? receita / atendidos : 0;
  const bTotal = (b: Raw["budgets"][number]) => Math.max(0, b.budget_items.reduce((s, i) => s + Number(i.price), 0) - Number(b.discount));
  const aprovados = raw.budgets.filter((b) => b.status === "aprovado" || b.status === "concluido");
  const conv = raw.budgets.length ? (aprovados.length / raw.budgets.length) * 100 : 0;

  const group = <T,>(arr: T[], key: (x: T) => string, val: (x: T) => number) => {
    const m = new Map<string, number>();
    arr.forEach((x) => m.set(key(x), (m.get(key(x)) ?? 0) + val(x)));
    return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  };
  const topProc = group(raw.done, (x) => x.description, () => 1).slice(0, 10);
  const proName = (id: string | null) => members.find((m) => m.id === id)?.name ?? "Sem profissional";
  const byPro = group(A.filter((x) => x.status === "atendido"), (x) => proName(x.professional_id), () => 1);
  const prodPro = group(raw.done, (x) => proName(x.budgets?.professional_id ?? null), (x) => Number(x.price));
  const expCat = group(raw.tx.filter((x) => x.type === "despesa"), (x) => x.category, (x) => Number(x.amount));

  // série mensal
  const months: string[] = [];
  for (let d = new Date(r.s.getFullYear(), r.s.getMonth(), 1); d <= r.e; d.setMonth(d.getMonth() + 1)) months.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  const mRec = months.map((m) => raw.tx.filter((x) => x.type === "receita" && x.paid_at?.startsWith(m)).reduce((s, x) => s + Number(x.amount), 0));
  const mDes = months.map((m) => raw.tx.filter((x) => x.type === "despesa" && x.paid_at?.startsWith(m)).reduce((s, x) => s + Number(x.amount), 0));
  const mAt = months.map((m) => raw.appts.filter((x) => x.status === "atendido" && ymd(new Date(x.starts_at)).startsWith(m)).length);
  const mLabel = months.map((m) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString("pt-BR", { month: "short" }));

  const csv = () => downloadCsv(`indicadores-${r.sY}-a-${r.eY}.csv`, ["Indicador", "Valor"], [
    ["Consultas atendidas", atendidos], ["Faltas", faltas], ["Taxa de faltas (%)", noShow.toFixed(1)], ["Cancelamentos", cancel],
    ["Taxa de confirmação (%)", confirmRate.toFixed(1)], ["Agendamentos online", online], ["Novos pacientes", raw.newPatients],
    ["Orçamentos criados", raw.budgets.length], ["Orçamentos aprovados", aprovados.length], ["Conversão de orçamentos (%)", conv.toFixed(1)],
    ...(canFinance ? [["Receita recebida", receita.toFixed(2)], ["Despesas pagas", despesa.toFixed(2)], ["Resultado", (receita - despesa).toFixed(2)], ["Ticket médio", ticket.toFixed(2)]] as [string, string][] : []),
  ]);

  return (
    <>
      <Header period={period} setPeriod={setPeriod} onCsv={csv} />
      <div className="kpis">
        <div className="kpi"><b>{atendidos}</b><span>Atendimentos</span><small>{raw.appts.length} agendados no período</small></div>
        <div className="kpi"><b className={noShow > 15 ? "down" : ""}>{noShow.toFixed(1).replace(".", ",")}%</b><span>Taxa de faltas</span><small>{faltas} faltas · {cancel} cancelamentos</small></div>
        <div className="kpi"><b>{confirmRate.toFixed(0)}%</b><span>Consultas confirmadas</span><small>{online} agendadas online</small></div>
        <div className="kpi"><b>{raw.newPatients}</b><span>Novos pacientes</span></div>
        <div className="kpi"><b>{conv.toFixed(0)}%</b><span>Conversão de orçamentos</span><small>{aprovados.length} de {raw.budgets.length} · {brl(aprovados.reduce((s, b) => s + bTotal(b), 0))}</small></div>
        {canFinance && <>
          <div className="kpi"><b className="up">{brl(receita)}</b><span>Faturamento recebido</span><small>Ticket médio {brl(ticket)}</small></div>
          <div className="kpi"><b className={receita - despesa < 0 ? "down" : ""}>{brl(receita - despesa)}</b><span>Resultado</span><small>Despesas {brl(despesa)} · margem {receita ? (((receita - despesa) / receita) * 100).toFixed(0) : 0}%</small></div>
        </>}
      </div>
      {months.length > 1 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2>{canFinance ? "Receitas e despesas por mês" : "Atendimentos por mês"}</h2>
          {canFinance ? <FlowChart labels={mLabel} a={mRec} b={mDes} aLabel="Receitas" bLabel="Despesas" /> : <FlowChart labels={mLabel} a={mAt} aLabel="Atendimentos" />}
        </div>
      )}
      <div className="g2" style={{ alignItems: "start" }}>
        <div className="card"><h2>Procedimentos mais realizados</h2><HBars rows={topProc} /></div>
        <div className="card"><h2>Atendimentos por profissional</h2><HBars rows={byPro} /></div>
        {canFinance && <div className="card"><h2>Produção por profissional</h2><p className="small mute">Valor dos procedimentos concluídos no período.</p><HBars rows={prodPro} format={brl} /></div>}
        {canFinance && <div className="card"><h2>Despesas por categoria</h2><HBars rows={expCat} format={brl} /></div>}
      </div>
    </>
  );
}

function Header({ period, setPeriod, onCsv }: { period: Period; setPeriod: (p: Period) => void; onCsv?: () => void }) {
  return (
    <div className="head">
      <div><h1>Relatórios e indicadores</h1><div className="sub">Desempenho da clínica no período</div></div>
      <div className="row">
        <select value={period} onChange={(e) => setPeriod(e.target.value as Period)} style={{ width: "auto" }} aria-label="Período">
          {PERIODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        {onCsv && <button className="btn ghost" onClick={onCsv}>Exportar CSV</button>}
      </div>
    </div>
  );
}

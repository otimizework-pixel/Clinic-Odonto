"use client";
import { useCallback, useEffect, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { Modal } from "@/components/Modal";
import { brl, fmtDate, ymd } from "@/lib/format";

interface Goal { id: string; title: string; metric: string; target: number; manual_value: number; period_start: string; period_end: string }
interface Task { id: string; title: string; description: string | null; status: "a_fazer" | "fazendo" | "feito"; priority: "baixa" | "media" | "alta"; assignee_id: string | null; due_date: string | null; goal_id: string | null }

const METRICS: Record<string, string> = {
  faturamento: "Faturamento recebido (R$)", novos_pacientes: "Novos pacientes", consultas_atendidas: "Consultas atendidas",
  orcamentos_aprovados: "Orçamentos aprovados", manual: "Valor informado manualmente",
};
const COLS: [Task["status"], string][] = [["a_fazer", "A fazer"], ["fazendo", "Em andamento"], ["feito", "Concluído"]];
const FOFA: [string, string][] = [["forcas", "Forças"], ["fraquezas", "Fraquezas"], ["oportunidades", "Oportunidades"], ["ameacas", "Ameaças"]];

export default function PlanejamentoPage() {
  const { sb, clinic, members, me, isAdmin, canFinance, toast, reloadClinic } = useClinic();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [progress, setProgress] = useState<Record<string, number | null>>({});
  const [tasks, setTasks] = useState<Task[]>([]);
  const [editGoal, setEditGoal] = useState<Partial<Goal> | null>(null);
  const [editTask, setEditTask] = useState<Partial<Task> | null>(null);
  const [mine, setMine] = useState(false);
  const fofa0 = ((clinic.settings as unknown as Record<string, unknown>).fofa ?? {}) as Record<string, string>;
  const [fofa, setFofa] = useState<Record<string, string>>(fofa0);

  const load = useCallback(async () => {
    const [{ data: g }, { data: t }] = await Promise.all([
      sb.from("goals").select("*").order("period_end", { ascending: false }),
      sb.from("tasks").select("*").order("due_date", { nullsFirst: false }).order("created_at"),
    ]);
    const gs = ((g as Goal[]) ?? []).map((x) => ({ ...x, target: Number(x.target), manual_value: Number(x.manual_value) }));
    setGoals(gs); setTasks((t as Task[]) ?? []);
    const pr: Record<string, number | null> = {};
    for (const x of gs) {
      const s = x.period_start, e = x.period_end, eTs = new Date(e + "T23:59:59").toISOString(), sTs = new Date(s + "T00:00:00").toISOString();
      if (x.metric === "manual") pr[x.id] = x.manual_value;
      else if (x.metric === "faturamento") {
        if (!canFinance) { pr[x.id] = null; continue; }
        const { data } = await sb.from("transactions").select("amount").eq("type", "receita").gte("paid_at", s).lte("paid_at", e);
        pr[x.id] = (data ?? []).reduce((a, r) => a + Number(r.amount), 0);
      } else if (x.metric === "novos_pacientes") {
        const { count } = await sb.from("patients").select("id", { count: "exact", head: true }).gte("created_at", sTs).lte("created_at", eTs); pr[x.id] = count ?? 0;
      } else if (x.metric === "consultas_atendidas") {
        const { count } = await sb.from("appointments").select("id", { count: "exact", head: true }).eq("status", "atendido").gte("starts_at", sTs).lte("starts_at", eTs); pr[x.id] = count ?? 0;
      } else if (x.metric === "orcamentos_aprovados") {
        const { count } = await sb.from("budgets").select("id", { count: "exact", head: true }).in("status", ["aprovado", "concluido"]).gte("approved_at", sTs).lte("approved_at", eTs); pr[x.id] = count ?? 0;
      }
    }
    setProgress(pr);
  }, [sb, canFinance]);
  useEffect(() => { load(); }, [load]);

  const move = async (t: Task, st: Task["status"]) => { await sb.from("tasks").update({ status: st }).eq("id", t.id); load(); };
  const saveFofa = async () => {
    const { error } = await sb.from("clinics").update({ settings: { ...clinic.settings, fofa } }).eq("id", clinic.id);
    if (error) toast("Erro: " + error.message); else { toast("Análise salva"); reloadClinic(); }
  };
  const fmtVal = (g: Goal, v: number) => (g.metric === "faturamento" ? brl(v) : v.toLocaleString("pt-BR"));
  const shownTasks = mine ? tasks.filter((t) => t.assignee_id === me.id) : tasks;
  const today = ymd(new Date());

  return (
    <>
      <div className="head">
        <div><h1>Planejamento e tarefas</h1><div className="sub">Metas da clínica, análise estratégica e o que a equipe precisa fazer</div></div>
        <div className="row">
          <button className="btn ghost" onClick={() => setEditGoal({ metric: "faturamento", period_start: ymd(new Date(new Date().getFullYear(), new Date().getMonth(), 1)), period_end: ymd(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0)) })}>+ Meta</button>
          <button className="btn coral" onClick={() => setEditTask({ status: "a_fazer", priority: "media" })}>+ Tarefa</button>
        </div>
      </div>

      <h2>Metas</h2>
      {goals.length === 0 && <p className="mute">Defina metas para acompanhar o desempenho (ex.: faturar R$ 80 mil no mês, 40 novos pacientes no trimestre).</p>}
      <div className="kpis">
        {goals.map((g) => {
          const v = progress[g.id];
          const pct = v == null ? 0 : Math.min(100, (v / (g.target || 1)) * 100);
          const total = (+new Date(g.period_end) - +new Date(g.period_start)) || 1;
          const elapsed = Math.min(1, Math.max(0, (Date.now() - +new Date(g.period_start)) / total));
          const onTrack = v != null && pct / 100 >= elapsed * 0.95;
          return (
            <button key={g.id} className="kpi" style={{ textAlign: "left", cursor: "pointer", font: "inherit", color: "inherit" }} onClick={() => setEditGoal(g)}>
              <span>{g.title}</span>
              <b>{v == null ? "—" : fmtVal(g, v)}</b>
              <div className="progress" style={{ margin: "6px 0" }}><div style={{ width: pct + "%", background: onTrack ? "var(--mintk)" : "var(--coral)" }} /></div>
              <small>{pct.toFixed(0)}% de {fmtVal(g, g.target)} · até {fmtDate(g.period_end)} {v != null && <span className={onTrack ? "up" : "down"}>· {onTrack ? "no ritmo" : "abaixo do ritmo"}</span>}</small>
            </button>
          );
        })}
      </div>

      <div className="row" style={{ justifyContent: "space-between", marginTop: 8 }}>
        <h2 style={{ margin: 0 }}>Tarefas</h2>
        <label className="chk" style={{ margin: 0 }}><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Só as minhas</label>
      </div>
      <div className="kan" style={{ marginTop: 10 }}>
        {COLS.map(([st, label]) => (
          <section className="lane" key={st} aria-label={label}>
            <h3><span>{label}</span><span className="mute">{shownTasks.filter((t) => t.status === st).length}</span></h3>
            {shownTasks.filter((t) => t.status === st).map((t) => (
              <div className="tick" key={t.id}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <b style={{ cursor: "pointer" }} onClick={() => setEditTask(t)}>{t.title}</b>
                  <span className={"chip " + (t.priority === "alta" ? "off" : t.priority === "media" ? "st-chegou" : "st-agendado")}>{t.priority}</span>
                </div>
                <div className="small mute">
                  {members.find((m) => m.id === t.assignee_id)?.name ?? "Sem responsável"}
                  {t.due_date && <span className={t.status !== "feito" && t.due_date < today ? "down" : ""}> · {fmtDate(t.due_date)}</span>}
                  {t.goal_id && <> · {goals.find((g) => g.id === t.goal_id)?.title}</>}
                </div>
                <div className="row" style={{ gap: 6, marginTop: 8 }}>
                  {COLS.filter(([s]) => s !== st).map(([s, l]) => <button key={s} className="btn ghost sm" onClick={() => move(t, s)}>{l}</button>)}
                </div>
              </div>
            ))}
          </section>
        ))}
      </div>

      <h2 style={{ marginTop: 24 }}>Análise estratégica (FOFA)</h2>
      <div className="g2">
        {FOFA.map(([k, l]) => (
          <label key={k} className="f card" style={{ margin: 0 }}>{l}
            <textarea rows={4} value={fofa[k] ?? ""} onChange={(e) => setFofa({ ...fofa, [k]: e.target.value })} readOnly={!isAdmin} placeholder={isAdmin ? "Um item por linha" : "Somente administradores editam"} />
          </label>
        ))}
      </div>
      {isAdmin && <button className="btn" style={{ marginTop: 12 }} onClick={saveFofa}>Salvar análise</button>}

      {editGoal && <GoalModal g={editGoal} onClose={() => setEditGoal(null)} onSaved={load} />}
      {editTask && <TaskModal t={editTask} goals={goals} onClose={() => setEditTask(null)} onSaved={load} />}
    </>
  );
}

function GoalModal({ g, onClose, onSaved }: { g: Partial<Goal>; onClose: () => void; onSaved: () => void }) {
  const { sb, clinic, toast } = useClinic();
  const [f, setF] = useState({ title: g.title ?? "", metric: g.metric ?? "faturamento", target: g.target ?? 0, manual_value: g.manual_value ?? 0, period_start: g.period_start ?? ymd(new Date()), period_end: g.period_end ?? ymd(new Date()) });
  const save = async () => {
    if (!f.title || !f.target) { toast("Informe título e alvo"); return; }
    const row = { ...f, clinic_id: clinic.id };
    const { error } = g.id ? await sb.from("goals").update(row).eq("id", g.id) : await sb.from("goals").insert(row);
    if (error) toast(error.message); else { onSaved(); onClose(); }
  };
  const del = async () => { await sb.from("goals").delete().eq("id", g.id!); onSaved(); onClose(); };
  return (
    <Modal title={g.id ? "Editar meta" : "Nova meta"} onClose={onClose} footer={<>{g.id && <button className="btn danger" onClick={del}>Excluir</button>}<button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn" onClick={save}>Salvar</button></>}>
      <label className="f">Título<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ex.: Faturamento de dezembro" /></label>
      <label className="f">Indicador<select value={f.metric} onChange={(e) => setF({ ...f, metric: e.target.value })}>{Object.entries(METRICS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <div className="g2">
        <label className="f">Alvo<input type="number" min={0} value={f.target} onChange={(e) => setF({ ...f, target: Number(e.target.value) })} /></label>
        {f.metric === "manual" && <label className="f">Valor atual<input type="number" min={0} value={f.manual_value} onChange={(e) => setF({ ...f, manual_value: Number(e.target.value) })} /></label>}
        <label className="f">Início<input type="date" value={f.period_start} onChange={(e) => setF({ ...f, period_start: e.target.value })} /></label>
        <label className="f">Fim<input type="date" value={f.period_end} onChange={(e) => setF({ ...f, period_end: e.target.value })} /></label>
      </div>
      <p className="small mute">O progresso é calculado automaticamente a partir da agenda, dos cadastros e do financeiro.</p>
    </Modal>
  );
}

function TaskModal({ t, goals, onClose, onSaved }: { t: Partial<Task>; goals: Goal[]; onClose: () => void; onSaved: () => void }) {
  const { sb, clinic, members, toast } = useClinic();
  const [f, setF] = useState({ title: t.title ?? "", description: t.description ?? "", status: t.status ?? "a_fazer", priority: t.priority ?? "media", assignee_id: t.assignee_id ?? "", due_date: t.due_date ?? "", goal_id: t.goal_id ?? "" });
  const save = async () => {
    if (!f.title.trim()) { toast("Informe o título"); return; }
    const row = { ...f, clinic_id: clinic.id, assignee_id: f.assignee_id || null, due_date: f.due_date || null, goal_id: f.goal_id || null };
    const { error } = t.id ? await sb.from("tasks").update(row).eq("id", t.id) : await sb.from("tasks").insert(row);
    if (error) toast(error.message); else { onSaved(); onClose(); }
  };
  const del = async () => { await sb.from("tasks").delete().eq("id", t.id!); onSaved(); onClose(); };
  return (
    <Modal title={t.id ? "Editar tarefa" : "Nova tarefa"} onClose={onClose} footer={<>{t.id && <button className="btn danger" onClick={del}>Excluir</button>}<button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn" onClick={save}>Salvar</button></>}>
      <label className="f">Título<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus /></label>
      <label className="f">Descrição<textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
      <div className="g2">
        <label className="f">Responsável<select value={f.assignee_id} onChange={(e) => setF({ ...f, assignee_id: e.target.value })}><option value="">Ninguém</option>{members.filter((m) => m.active).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label className="f">Prazo<input type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></label>
        <label className="f">Prioridade<select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as Task["priority"] })}><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option></select></label>
        <label className="f">Meta relacionada<select value={f.goal_id} onChange={(e) => setF({ ...f, goal_id: e.target.value })}><option value="">Nenhuma</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</select></label>
      </div>
    </Modal>
  );
}

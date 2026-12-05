"use client";
import { useEffect, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import type { Appointment, Patient, Transaction } from "@/lib/types";
import { STATUS_LABEL, brl, fmtDate, fmtDateTime } from "@/lib/format";

export function HistoricoTab({ p }: { p: Patient }) {
  const { sb, members, canFinance } = useClinic();
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [tx, setTx] = useState<Transaction[]>([]);
  useEffect(() => {
    sb.from("appointments").select("*").eq("patient_id", p.id).order("starts_at", { ascending: false }).limit(100).then(({ data }) => setAppts((data as Appointment[]) ?? []));
    if (canFinance) sb.from("transactions").select("*").eq("patient_id", p.id).order("due_date", { ascending: false }).then(({ data }) => setTx((data as Transaction[]) ?? []));
  }, [sb, p.id, canFinance]);
  const faltas = appts.filter((a) => a.status === "faltou").length;
  const aberto = tx.filter((t) => t.type === "receita" && !t.paid_at).reduce((s, t) => s + Number(t.amount), 0);
  const pago = tx.filter((t) => t.type === "receita" && t.paid_at).reduce((s, t) => s + Number(t.amount), 0);
  return (
    <>
      <div className="kpis">
        <div className="kpi"><b>{appts.filter((a) => a.status === "atendido").length}</b><span>Atendimentos</span></div>
        <div className="kpi"><b>{faltas}</b><span>Faltas</span></div>
        {canFinance && <><div className="kpi"><b>{brl(pago)}</b><span>Pago</span></div><div className="kpi"><b>{brl(aberto)}</b><span>A receber</span></div></>}
      </div>
      <div className={canFinance ? "g2" : ""} style={{ alignItems: "start" }}>
        <div className="card">
          <h2>Consultas</h2>
          {appts.length === 0 && <p className="mute">Sem consultas.</p>}
          <table><tbody>
            {appts.map((a) => (
              <tr key={a.id}><td className="nowrap">{fmtDateTime(a.starts_at)}</td><td>{a.procedure || "Consulta"}<div className="small mute">{members.find((m) => m.id === a.professional_id)?.name}</div></td><td><span className={"chip st-" + a.status}>{STATUS_LABEL[a.status]}</span></td></tr>
            ))}
          </tbody></table>
        </div>
        {canFinance && (
          <div className="card">
            <h2>Pagamentos</h2>
            {tx.length === 0 && <p className="mute">Sem lançamentos.</p>}
            <table><tbody>
              {tx.map((t) => (
                <tr key={t.id}><td className="nowrap">{fmtDate(t.due_date)}</td><td>{t.description}{t.installment ? ` (${t.installment})` : ""}</td><td className="num">{brl(t.amount)}</td><td>{t.paid_at ? <span className="chip on">pago</span> : <span className="chip off">aberto</span>}</td></tr>
              ))}
            </tbody></table>
          </div>
        )}
      </div>
    </>
  );
}

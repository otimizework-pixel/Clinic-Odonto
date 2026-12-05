"use client";
import { useEffect, useRef, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { Odontogram, TOOTH_STATUS } from "@/components/Odontogram";
import type { Patient, Teeth } from "@/lib/types";

export function OdontogramaTab({ p }: { p: Patient }) {
  const { sb, clinic, toast } = useClinic();
  const [teeth, setTeeth] = useState<Teeth | null>(null);
  const [state, setState] = useState<"salvo" | "salvando" | "pendente">("salvo");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Teeth>({});

  useEffect(() => {
    sb.from("odontograms").select("teeth").eq("patient_id", p.id).maybeSingle().then(({ data }) => setTeeth((data?.teeth as Teeth) ?? {}));
  }, [sb, p.id]);

  const persist = async () => {
    setState("salvando");
    const { error } = await sb.from("odontograms").upsert({ patient_id: p.id, clinic_id: clinic.id, teeth: latest.current, updated_at: new Date().toISOString() });
    if (error) { toast("Erro ao salvar odontograma"); setState("pendente"); } else setState("salvo");
  };
  const change = (t: Teeth) => {
    setTeeth(t); latest.current = t; setState("pendente");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(persist, 700);
  };
  useEffect(() => () => { if (timer.current) { clearTimeout(timer.current); persist(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!teeth) return <div className="empty">Carregando…</div>;
  const counts = Object.values(teeth).reduce<Record<string, number>>((c, t) => { c[t.status] = (c[t.status] ?? 0) + 1; return c; }, {});
  const notes = Object.entries(teeth).filter(([, t]) => t.note);
  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>Odontograma</h2>
        <span className="small mute">{state === "salvo" ? "Salvo" : state === "salvando" ? "Salvando…" : "Alterações pendentes"}</span>
      </div>
      <Odontogram teeth={teeth} onChange={change} />
      {Object.keys(counts).length > 0 && (
        <p className="small" style={{ marginTop: 10 }}>
          {Object.entries(counts).filter(([k]) => k !== "higido").map(([k, n]) => `${TOOTH_STATUS[k as keyof typeof TOOTH_STATUS].label}: ${n}`).join(" · ")}
        </p>
      )}
      {notes.length > 0 && <ul className="small">{notes.map(([k, t]) => <li key={k}><b>{k}</b>: {t.note}</li>)}</ul>}
    </div>
  );
}

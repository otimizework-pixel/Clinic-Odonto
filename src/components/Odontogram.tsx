"use client";
import { useState } from "react";
import type { Teeth, ToothStatus } from "@/lib/types";

export const TOOTH_STATUS: Record<ToothStatus, { label: string; color: string; faces: boolean }> = {
  higido: { label: "Hígido", color: "transparent", faces: false },
  carie: { label: "Cárie", color: "#ff6b57", faces: true },
  restaurado: { label: "Restaurado", color: "#3b8fd1", faces: true },
  fratura: { label: "Fratura", color: "#e0457b", faces: true },
  canal: { label: "Canal", color: "#8b5cf6", faces: false },
  coroa: { label: "Coroa", color: "#f2b705", faces: false },
  implante: { label: "Implante", color: "#14a37f", faces: false },
  extrair: { label: "Extração indicada", color: "#ff9f1c", faces: false },
  ausente: { label: "Ausente", color: "#9aa9b4", faces: false },
};

const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

/** Nome da face pela posição no desenho: cima, baixo, esquerda, direita, centro. */
function faceName(tooth: number, pos: "T" | "B" | "L" | "R" | "C") {
  const q = Math.floor(tooth / 10);
  const upper = q === 1 || q === 2;
  const mesialRight = q === 1 || q === 4; // quadrantes do lado direito do paciente aparecem à esquerda
  const anterior = tooth % 10 <= 3;
  if (pos === "C") return anterior ? "I" : "O";
  if (pos === "T") return upper ? "V" : "L";
  if (pos === "B") return upper ? "P" : "V";
  if (pos === "L") return mesialRight ? "D" : "M";
  return mesialRight ? "M" : "D";
}

export function Odontogram({ teeth, onChange, readOnly }: { teeth: Teeth; onChange?: (t: Teeth) => void; readOnly?: boolean }) {
  const [tool, setTool] = useState<ToothStatus>("carie");
  const [sel, setSel] = useState<number | null>(null);

  const apply = (n: number, pos?: "T" | "B" | "L" | "R" | "C") => {
    if (readOnly || !onChange) return;
    setSel(n);
    const key = String(n);
    const cur = teeth[key];
    const next: Teeth = { ...teeth };
    if (tool === "higido") { delete next[key]; onChange(next); return; }
    if (TOOTH_STATUS[tool].faces && pos) {
      const f = faceName(n, pos);
      const faces = cur?.status === tool ? [...(cur.faces ?? [])] : [];
      const i = faces.indexOf(f);
      if (i >= 0) faces.splice(i, 1); else faces.push(f);
      if (faces.length) next[key] = { ...cur, status: tool, faces };
      else delete next[key];
    } else {
      next[key] = cur?.status === tool ? { status: "higido" } : { ...cur, status: tool, faces: undefined };
      if (next[key].status === "higido") delete next[key];
    }
    onChange(next);
  };

  const W = 16 * 46 + 20, H = 180, S = 34;
  const drawTooth = (n: number, x: number, y: number, labelBelow: boolean) => {
    const t = teeth[String(n)];
    const st = t?.status ?? "higido";
    const col = TOOTH_STATUS[st].color;
    const whole = !TOOTH_STATUS[st].faces && st !== "higido";
    const faceFill = (pos: "T" | "B" | "L" | "R" | "C") =>
      TOOTH_STATUS[st].faces && t?.faces?.includes(faceName(n, pos)) ? col : "var(--bg)";
    const i = 9; // tamanho do quadrado central
    const c = S / 2;
    const polys: [("T" | "B" | "L" | "R" | "C"), string][] = [
      ["T", `0,0 ${S},0 ${c + i},${c - i} ${c - i},${c - i}`],
      ["B", `0,${S} ${S},${S} ${c + i},${c + i} ${c - i},${c + i}`],
      ["L", `0,0 ${c - i},${c - i} ${c - i},${c + i} 0,${S}`],
      ["R", `${S},0 ${c + i},${c - i} ${c + i},${c + i} ${S},${S}`],
      ["C", `${c - i},${c - i} ${c + i},${c - i} ${c + i},${c + i} ${c - i},${c + i}`],
    ];
    return (
      <g key={n} transform={`translate(${x},${y})`} style={{ cursor: readOnly ? "default" : "pointer" }}>
        <text x={c} y={labelBelow ? S + 18 : -8} textAnchor="middle" fontSize="13" fill={sel === n ? "var(--coral)" : "var(--mute)"} fontWeight={sel === n ? 700 : 500}>{n}</text>
        {polys.map(([pos, pts]) => (
          <polygon key={pos} points={pts} fill={whole ? col : faceFill(pos)} stroke="var(--mute)" strokeWidth="1"
            opacity={st === "ausente" ? 0.45 : 1} onClick={() => apply(n, pos)}>
            <title>{`Dente ${n} — face ${faceName(n, pos)}: ${TOOTH_STATUS[st].label}`}</title>
          </polygon>
        ))}
        {(st === "ausente" || st === "extrair") && (
          <path d={`M3 3L${S - 3} ${S - 3}M${S - 3} 3L3 ${S - 3}`} stroke="var(--ink)" strokeWidth="2" pointerEvents="none" />
        )}
        {st === "implante" && <path d={`M${c} 4V${S - 4}M${c - 6} 10H${c + 6}M${c - 6} 17H${c + 6}M${c - 6} 24H${c + 6}`} stroke="#fff" strokeWidth="2" pointerEvents="none" />}
      </g>
    );
  };

  const selT = sel != null ? teeth[String(sel)] : undefined;
  return (
    <div className="odo">
      {!readOnly && (
        <div className="row" style={{ marginBottom: 10 }} role="radiogroup" aria-label="Condição a aplicar">
          {(Object.keys(TOOTH_STATUS) as ToothStatus[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={tool === k} onClick={() => setTool(k)}
              className={"btn sm " + (tool === k ? "" : "ghost")}>
              <i style={{ display: "inline-block", width: 12, height: 12, borderRadius: 3, background: TOOTH_STATUS[k].color, border: "1px solid var(--line)" }} />
              {TOOTH_STATUS[k].label}
            </button>
          ))}
        </div>
      )}
      <div className="scroll">
        <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: 560 }} role="img" aria-label="Odontograma">
          <line x1={W / 2} y1={10} x2={W / 2} y2={H - 10} stroke="var(--line)" strokeDasharray="4 4" />
          <line x1={10} y1={H / 2} x2={W - 10} y2={H / 2} stroke="var(--line)" strokeDasharray="4 4" />
          {UPPER.map((n, i) => drawTooth(n, 10 + i * 46 + (i >= 8 ? 6 : 0), 32, false))}
          {LOWER.map((n, i) => drawTooth(n, 10 + i * 46 + (i >= 8 ? 6 : 0), H - 32 - S - 4, true))}
        </svg>
      </div>
      {!readOnly && (
        <p className="small mute" style={{ marginTop: 8 }}>
          Escolha a condição e clique no dente. Cárie, restauração e fratura marcam a face clicada (V, L/P, M, D, O/I); as demais marcam o dente inteiro. Clique de novo para desfazer.
        </p>
      )}
      {sel != null && !readOnly && onChange && (
        <div className="row" style={{ marginTop: 8 }}>
          <span className="small"><b>Dente {sel}</b>: {TOOTH_STATUS[selT?.status ?? "higido"].label}{selT?.faces?.length ? ` (${selT.faces.join(", ")})` : ""}</span>
          <input className="grow" placeholder={`Observação do dente ${sel}`} value={selT?.note ?? ""}
            onChange={(e) => {
              const k = String(sel);
              const cur = teeth[k] ?? { status: "higido" as ToothStatus };
              onChange({ ...teeth, [k]: { ...cur, note: e.target.value } });
            }} />
        </div>
      )}
    </div>
  );
}

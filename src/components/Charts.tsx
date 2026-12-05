"use client";
import { useEffect, useRef, useState } from "react";

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => setW(Math.max(260, e[0].contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return { ref, w };
}

const short = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(1).replace(".", ",") + " mi";
  if (a >= 1e3) return (v / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(".", ",") + " mil";
  return String(Math.round(v));
};

/** Barras agrupadas (entradas × saídas) com linha opcional de saldo acumulado. */
export function FlowChart({ labels, a, b, line, aLabel, bLabel, lineLabel, height = 260 }: {
  labels: string[]; a: number[]; b?: number[]; line?: number[]; aLabel: string; bLabel?: string; lineLabel?: string; height?: number;
}) {
  const { ref, w } = useWidth();
  const H = height, m = { t: 16, r: 12, b: 28, l: 52 };
  const iw = w - m.l - m.r, ih = H - m.t - m.b;
  const vals = [...a, ...(b ?? []), ...(line ?? []), 0];
  const max = Math.max(...vals, 1), min = Math.min(...vals, 0);
  const y = (v: number) => m.t + ih - ((v - min) / (max - min)) * ih;
  const n = labels.length, bw = iw / Math.max(n, 1);
  const barW = Math.max(2, (bw * 0.7) / (b ? 2 : 1));
  const ticks = 4, step = (max - min) / ticks;
  const every = Math.ceil(n / Math.max(1, Math.floor(iw / 44)));
  return (
    <div ref={ref}>
      <svg width={w} height={H} role="img" aria-label={`${aLabel}${bLabel ? " e " + bLabel : ""}`} style={{ display: "block" }}>
        {Array.from({ length: ticks + 1 }, (_, i) => min + step * i).map((v, i) => (
          <g key={i}>
            <line x1={m.l} x2={w - m.r} y1={y(v)} y2={y(v)} stroke="var(--line)" />
            <text x={m.l - 6} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--mute)">{short(v)}</text>
          </g>
        ))}
        {labels.map((l, i) => {
          const x0 = m.l + i * bw + (bw - barW * (b ? 2 : 1)) / 2;
          return (
            <g key={i}>
              <rect x={x0} y={y(Math.max(0, a[i]))} width={barW} height={Math.abs(y(a[i]) - y(0))} fill="var(--mintk)" rx={2}><title>{`${l}: ${aLabel} ${a[i].toLocaleString("pt-BR")}`}</title></rect>
              {b && <rect x={x0 + barW} y={y(Math.max(0, b[i]))} width={barW} height={Math.abs(y(b[i]) - y(0))} fill="var(--coral)" rx={2}><title>{`${l}: ${bLabel} ${b[i].toLocaleString("pt-BR")}`}</title></rect>}
              {i % every === 0 && <text x={m.l + i * bw + bw / 2} y={H - 8} textAnchor="middle" fontSize="12" fill="var(--mute)">{l}</text>}
            </g>
          );
        })}
        {line && (
          <polyline fill="none" stroke="var(--brand)" strokeWidth="2.5"
            points={line.map((v, i) => `${m.l + i * bw + bw / 2},${y(v)}`).join(" ")} />
        )}
      </svg>
      <div className="row small mute" style={{ gap: 14, marginTop: 4 }}>
        <span><i style={{ display: "inline-block", width: 10, height: 10, background: "var(--mintk)", borderRadius: 2, marginRight: 4 }} />{aLabel}</span>
        {bLabel && <span><i style={{ display: "inline-block", width: 10, height: 10, background: "var(--coral)", borderRadius: 2, marginRight: 4 }} />{bLabel}</span>}
        {lineLabel && <span><i style={{ display: "inline-block", width: 14, height: 3, background: "var(--brand)", marginRight: 4, verticalAlign: 3 }} />{lineLabel}</span>}
      </div>
    </div>
  );
}

/** Barras horizontais em HTML (rótulo · barra · valor). */
export function HBars({ rows, format = (v: number) => String(v) }: { rows: { label: string; value: number }[]; format?: (v: number) => string }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  if (!rows.length) return <p className="mute small">Sem dados no período.</p>;
  return (
    <div className="bars">
      {rows.map((r) => (
        <div className="b" key={r.label}>
          <span title={r.label} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</span>
          <div className="track"><div className="fill" style={{ width: `${(r.value / max) * 100}%` }} /></div>
          <span className="num">{format(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** Gera e baixa um CSV (separador ; para abrir certo no Excel em português). */
export function downloadCsv(name: string, header: string[], rows: (string | number | null)[][]) {
  const esc = (v: string | number | null) => {
    const s = v == null ? "" : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = "﻿" + [header, ...rows].map((r) => r.map(esc).join(";")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

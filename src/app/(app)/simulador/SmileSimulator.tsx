"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Simulação visual de clareamento / lentes: o profissional pinta os dentes na foto
 * e o sistema clareia e uniformiza só a área pintada. A foto não sai do navegador.
 */
export function SmileSimulator() {
  const base = useRef<HTMLCanvasElement>(null);   // foto original
  const mask = useRef<HTMLCanvasElement>(null);   // área pintada (invisível)
  const view = useRef<HTMLCanvasElement>(null);   // resultado exibido
  const [loaded, setLoaded] = useState(false);
  const [shade, setShade] = useState(60);
  const [smooth, setSmooth] = useState(30);
  const [brush, setBrush] = useState(22);
  const [erase, setErase] = useState(false);
  const [split, setSplit] = useState(50);
  const [showMask, setShowMask] = useState(true);
  const drawing = useRef(false);

  const load = (file: File) => {
    const img = new Image();
    img.onload = () => {
      const max = 1400, k = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.round(img.width * k), h = Math.round(img.height * k);
      for (const c of [base.current!, mask.current!, view.current!]) { c.width = w; c.height = h; }
      base.current!.getContext("2d")!.drawImage(img, 0, 0, w, h);
      mask.current!.getContext("2d")!.clearRect(0, 0, w, h);
      setLoaded(true);
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
  };

  const render = useCallback(() => {
    const b = base.current, m = mask.current, v = view.current;
    if (!b || !m || !v || !b.width) return;
    const w = b.width, h = b.height;
    const src = b.getContext("2d")!.getImageData(0, 0, w, h);
    const mk = m.getContext("2d")!.getImageData(0, 0, w, h).data;
    const out = new ImageData(new Uint8ClampedArray(src.data), w, h);
    const d = out.data, s = src.data, k = shade / 100, sm = smooth / 100;
    const cut = Math.round((split / 100) * w);
    const r = 2; // raio do alisamento
    for (let y = 0; y < h; y++) {
      for (let x = cut; x < w; x++) {
        const i = (y * w + x) * 4, a = mk[i + 3] / 255;
        if (!a) continue;
        let R = s[i], G = s[i + 1], B = s[i + 2];
        if (sm > 0 && x > r && y > r && x < w - r && y < h - r) {
          let sr = 0, sg = 0, sb = 0, n = 0;
          for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const j = ((y + dy) * w + x + dx) * 4; sr += s[j]; sg += s[j + 1]; sb += s[j + 2]; n++; }
          R += (sr / n - R) * sm; G += (sg / n - G) * sm; B += (sb / n - B) * sm;
        }
        const L = 0.299 * R + 0.587 * G + 0.114 * B;
        // reduz o amarelo (puxa para a luminância) e clareia
        R += (L - R) * k * 0.7; G += (L - G) * k * 0.7; B += (L - B) * k * 0.9;
        R += (255 - R) * k * 0.45; G += (255 - G) * k * 0.45; B += (255 - B) * k * 0.5;
        d[i] = s[i] + (R - s[i]) * a; d[i + 1] = s[i + 1] + (G - s[i + 1]) * a; d[i + 2] = s[i + 2] + (B - s[i + 2]) * a;
      }
    }
    const ctx = v.getContext("2d")!;
    ctx.putImageData(out, 0, 0);
    if (showMask) { ctx.globalAlpha = 0.25; ctx.drawImage(m, 0, 0); ctx.globalAlpha = 1; }
    ctx.fillStyle = "#fff"; ctx.fillRect(cut - 1, 0, 2, h);
    ctx.font = `${Math.max(14, w / 45)}px sans-serif`; ctx.fillStyle = "rgba(0,0,0,.55)";
    ctx.fillRect(8, 8, ctx.measureText("Antes").width + 16, Math.max(14, w / 45) + 12);
    ctx.fillRect(w - ctx.measureText("Depois").width - 24, 8, ctx.measureText("Depois").width + 16, Math.max(14, w / 45) + 12);
    ctx.fillStyle = "#fff"; ctx.fillText("Antes", 16, 8 + Math.max(14, w / 45)); ctx.fillText("Depois", w - ctx.measureText("Depois").width - 16, 8 + Math.max(14, w / 45));
  }, [shade, smooth, split, showMask]);

  useEffect(() => { if (loaded) render(); }, [loaded, render]);

  const paint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const v = view.current!, rect = v.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * v.width, y = ((e.clientY - rect.top) / rect.height) * v.height;
    const ctx = mask.current!.getContext("2d")!;
    ctx.globalCompositeOperation = erase ? "destination-out" : "source-over";
    ctx.fillStyle = "rgb(255,107,87)";
    ctx.beginPath(); ctx.arc(x, y, brush * (v.width / rect.width) / 2, 0, Math.PI * 2); ctx.fill();
    render();
  };

  const save = () => {
    const prev = showMask; setShowMask(false);
    setTimeout(() => {
      view.current!.toBlob((b) => {
        if (!b) return;
        const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "simulacao-sorriso.jpg"; a.click();
        setShowMask(prev);
      }, "image/jpeg", 0.92);
    }, 50);
  };

  return (
    <div className="cols">
      <div className="card" style={{ padding: 12 }}>
        {!loaded && (
          <label className="empty" style={{ display: "block", border: "2px dashed var(--line)", borderRadius: 12, cursor: "pointer" }}>
            <b>Escolha uma foto do sorriso</b><br />Foto de frente, bem iluminada. A imagem fica só neste navegador.
            <input type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
          </label>
        )}
        <canvas ref={base} hidden />
        <canvas ref={mask} hidden />
        <canvas ref={view} style={{ width: "100%", display: loaded ? "block" : "none", borderRadius: 10, touchAction: "none", cursor: "crosshair" }}
          onPointerDown={(e) => { drawing.current = true; (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId); paint(e); }}
          onPointerMove={(e) => drawing.current && paint(e)}
          onPointerUp={() => { drawing.current = false; }} />
      </div>
      <div className="card">
        <h2>Clareamento e lentes</h2>
        <ol className="small" style={{ paddingLeft: 18 }}>
          <li>Carregue a foto.</li><li>Pinte os dentes com o pincel (arraste sobre eles).</li><li>Ajuste o tom e a uniformização; arraste a divisória para comparar.</li>
        </ol>
        <label className="f">Tom (clareamento): {shade}%<input type="range" min={0} max={100} value={shade} onChange={(e) => setShade(Number(e.target.value))} style={{ padding: 0 }} /></label>
        <label className="f">Uniformização (lentes/facetas): {smooth}%<input type="range" min={0} max={100} value={smooth} onChange={(e) => setSmooth(Number(e.target.value))} style={{ padding: 0 }} /></label>
        <label className="f">Divisória antes/depois: {split}%<input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} style={{ padding: 0 }} /></label>
        <label className="f">Pincel: {brush}px<input type="range" min={6} max={60} value={brush} onChange={(e) => setBrush(Number(e.target.value))} style={{ padding: 0 }} /></label>
        <div className="row">
          <button className={"btn sm " + (erase ? "" : "ghost")} onClick={() => setErase(!erase)}>{erase ? "Borracha ativa" : "Borracha"}</button>
          <label className="chk" style={{ margin: 0 }}><input type="checkbox" checked={showMask} onChange={(e) => setShowMask(e.target.checked)} /> Mostrar área pintada</label>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn" onClick={save} disabled={!loaded}>Baixar imagem</button>
          {loaded && <label className="btn ghost">Outra foto<input type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} /></label>}
        </div>
        <p className="small mute" style={{ marginTop: 10 }}>Ilustração para conversa com o paciente; não representa garantia de resultado.</p>
      </div>
    </div>
  );
}

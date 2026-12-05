import { fmtDate, fmtTime, firstName, waPhone } from "./format";

/** Preenche {paciente}, {clinica}, {data}, {hora}, {link} num modelo de mensagem. */
export function fillTemplate(tpl: string, v: { paciente?: string | null; clinica?: string; starts_at?: string; link?: string }) {
  return tpl
    .replaceAll("{paciente}", firstName(v.paciente))
    .replaceAll("{clinica}", v.clinica ?? "")
    .replaceAll("{data}", v.starts_at ? fmtDate(v.starts_at) : "")
    .replaceAll("{hora}", v.starts_at ? fmtTime(v.starts_at) : "")
    .replaceAll("{link}", v.link ?? "");
}

/** Link "clique para conversar" do WhatsApp com a mensagem pronta. Funciona sem nenhuma configuração. */
export function waLink(phone: string | null | undefined, text: string) {
  const p = waPhone(phone);
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

export const appUrl = () =>
  (process.env.NEXT_PUBLIC_APP_URL || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");

export const brl = (v: number | string | null | undefined) =>
  Number(v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const pad = (n: number) => String(n).padStart(2, "0");

/** Data local AAAA-MM-DD (nunca toISOString, que usa UTC). */
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Converte "AAAA-MM-DD" em Date local (evita o deslocamento de fuso de new Date("AAAA-MM-DD")). */
export const parseYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

export const fmtDate = (s: string | null | undefined) =>
  !s ? "—" : (s.length === 10 ? parseYmd(s) : new Date(s)).toLocaleDateString("pt-BR");

export const fmtTime = (s: string) => new Date(s).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export const fmtDateTime = (s: string) =>
  new Date(s).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export const weekday = (d: Date) => d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

export const age = (birth: string | null) => {
  if (!birth) return null;
  const b = parseYmd(birth), n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return a;
};

export const firstName = (s: string | null | undefined) => (s ?? "").trim().split(/\s+/)[0] ?? "";

export const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

/** Dígitos de telefone com DDI 55 para o WhatsApp. */
export const waPhone = (s: string | null | undefined) => {
  const d = digits(s);
  if (!d) return "";
  return d.length <= 11 ? "55" + d : d;
};

export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

export const STATUS_LABEL: Record<string, string> = {
  agendado: "Agendado", confirmado: "Confirmado", chegou: "Na recepção", em_atendimento: "Em atendimento",
  atendido: "Atendido", faltou: "Faltou", cancelado: "Cancelado",
};

export const ROLE_LABEL: Record<string, string> = {
  admin: "Administrador", dentista: "Dentista", recepcao: "Recepção", financeiro: "Financeiro",
};

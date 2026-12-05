/** Questionário de anamnese odontológica. Usado pela tela e pelo preenchimento por voz com IA. */
export type QKind = "text" | "bool";
export interface Question { key: string; label: string; kind: QKind; group: string; detail?: boolean }

export const ANAMNESE: Question[] = [
  { key: "queixa_principal", label: "Queixa principal / motivo da consulta", kind: "text", group: "Motivo" },
  { key: "tratamento_medico", label: "Está em tratamento médico?", kind: "bool", group: "Saúde geral", detail: true },
  { key: "medicamentos", label: "Medicamentos em uso", kind: "text", group: "Saúde geral" },
  { key: "alergias", label: "Alergias (medicamentos, látex, anestésicos, alimentos)", kind: "text", group: "Saúde geral" },
  { key: "hipertensao", label: "Hipertensão", kind: "bool", group: "Condições" },
  { key: "diabetes", label: "Diabetes", kind: "bool", group: "Condições" },
  { key: "cardiopatia", label: "Problemas cardíacos", kind: "bool", group: "Condições", detail: true },
  { key: "coagulacao", label: "Problemas de coagulação / usa anticoagulante", kind: "bool", group: "Condições" },
  { key: "asma", label: "Asma ou problemas respiratórios", kind: "bool", group: "Condições" },
  { key: "epilepsia", label: "Epilepsia / convulsões", kind: "bool", group: "Condições" },
  { key: "hepatite", label: "Hepatite ou doença no fígado", kind: "bool", group: "Condições" },
  { key: "renal", label: "Problemas renais", kind: "bool", group: "Condições" },
  { key: "infecciosa", label: "Doença infectocontagiosa (HIV, tuberculose…)", kind: "bool", group: "Condições", detail: true },
  { key: "bifosfonatos", label: "Osteoporose / usa bifosfonatos", kind: "bool", group: "Condições" },
  { key: "gestante", label: "Gestante ou amamentando", kind: "bool", group: "Condições", detail: true },
  { key: "fumante", label: "Fumante", kind: "bool", group: "Hábitos" },
  { key: "alcool", label: "Consome álcool com frequência", kind: "bool", group: "Hábitos" },
  { key: "bruxismo", label: "Range ou aperta os dentes (bruxismo)", kind: "bool", group: "Hábitos" },
  { key: "anestesia_reacao", label: "Já teve reação a anestesia odontológica?", kind: "bool", group: "Histórico odontológico", detail: true },
  { key: "cirurgias", label: "Cirurgias ou internações anteriores", kind: "text", group: "Histórico odontológico" },
  { key: "sangramento_gengival", label: "Sangramento na gengiva", kind: "bool", group: "Histórico odontológico" },
  { key: "sensibilidade", label: "Sensibilidade nos dentes", kind: "bool", group: "Histórico odontológico" },
  { key: "dor_atm", label: "Dor na articulação / estalos ao abrir a boca", kind: "bool", group: "Histórico odontológico" },
  { key: "ultima_visita", label: "Última visita ao dentista", kind: "text", group: "Histórico odontológico" },
  { key: "observacoes", label: "Observações", kind: "text", group: "Observações" },
];

export type AnamneseAnswers = Record<string, string | boolean | null>;

/** Itens que geram alerta na ficha do paciente. */
export function anamneseAlerts(a: AnamneseAnswers): string[] {
  const out: string[] = [];
  if (typeof a.alergias === "string" && a.alergias.trim() && !/^n(ã|a)o|nenhum/i.test(a.alergias.trim())) out.push("Alergia: " + a.alergias.trim());
  for (const q of ANAMNESE) {
    if (q.kind === "bool" && a[q.key] === true && q.group === "Condições") {
      const det = a[q.key + "_detalhe"];
      out.push(q.label + (typeof det === "string" && det ? ` (${det})` : ""));
    }
  }
  if (a.anestesia_reacao === true) out.push("Já teve reação à anestesia");
  return out;
}

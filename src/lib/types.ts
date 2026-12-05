export type Role = "admin" | "dentista" | "recepcao" | "financeiro";

export interface Clinic {
  id: string; name: string; slug: string; phone: string | null; email: string | null;
  address: string | null; cnpj: string | null; logo_url: string | null; primary_color: string;
  timezone: string; online_booking: boolean;
  settings: {
    hours: Record<string, [string, string]>; lunch?: [string, string] | null; slot_minutes: number;
    return_months: number; msg_confirmacao: string; msg_retorno: string; msg_receita: string;
  };
}
export interface Member {
  id: string; clinic_id: string; user_id: string | null; name: string; email: string; role: Role;
  cro: string | null; specialty: string | null; color: string; attends: boolean; active: boolean;
}
export interface Patient {
  id: string; clinic_id: string; name: string; cpf: string | null; birth_date: string | null;
  gender: string | null; phone: string | null; email: string | null; address: string | null;
  insurance: string | null; insurance_number: string | null; alerts: string | null; notes: string | null;
  tags: string[]; last_visit: string | null; last_return_alert: string | null; archived: boolean; created_at: string;
}
export type ApptStatus = "agendado" | "confirmado" | "chegou" | "em_atendimento" | "atendido" | "faltou" | "cancelado";
export interface Appointment {
  id: string; clinic_id: string; patient_id: string | null; professional_id: string | null;
  guest_name: string | null; guest_phone: string | null; starts_at: string; ends_at: string;
  procedure: string | null; status: ApptStatus; source: "interno" | "online"; notes: string | null;
  room: string | null; confirm_token: string; reminder_sent_at: string | null; confirmed_at: string | null;
  checked_in_at: string | null; called_at: string | null; started_at: string | null; finished_at: string | null;
  patients?: Pick<Patient, "name" | "phone" | "alerts"> | null;
}
export interface Procedure { id: string; name: string; category: string; price: number; duration_min: number; active: boolean }
export interface Budget {
  id: string; patient_id: string; professional_id: string | null; title: string;
  status: "aberto" | "aprovado" | "recusado" | "concluido"; discount: number; installments: number;
  notes: string | null; approved_at: string | null; created_at: string; budget_items?: BudgetItem[];
  patients?: { name: string } | null;
}
export interface BudgetItem {
  id: string; budget_id: string; procedure_id: string | null; description: string; tooth: string | null;
  price: number; done: boolean;
}
export interface Transaction {
  id: string; type: "receita" | "despesa"; category: string; description: string; amount: number;
  due_date: string; paid_at: string | null; method: string | null; patient_id: string | null;
  budget_id: string | null; installment: string | null; patients?: { name: string } | null;
}
export interface PrescriptionItem { medicamento: string; posologia: string; quantidade?: string }
export interface Prescription {
  id: string; patient_id: string; professional_id: string | null; kind: "receita" | "atestado" | "orientacao";
  items: PrescriptionItem[]; notes: string | null; public_token: string; sent_at: string | null; created_at: string;
}
export type ToothStatus = "higido" | "carie" | "restaurado" | "canal" | "extrair" | "ausente" | "implante" | "coroa" | "fratura";
export type Teeth = Record<string, { status: ToothStatus; faces?: string[]; note?: string }>;

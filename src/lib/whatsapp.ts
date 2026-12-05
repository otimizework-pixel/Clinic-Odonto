import "server-only";
import { waPhone } from "./format";

/**
 * Envio automático pela WhatsApp Business Cloud API (Meta).
 * Mensagens iniciadas pela clínica exigem um modelo (template) aprovado pela Meta.
 * Configure um modelo com UM parâmetro de corpo ({{1}}) e o texto completo vai nele.
 */
export function whatsappConfigured(kind: "lembrete" | "retorno") {
  const tpl = kind === "lembrete" ? process.env.WHATSAPP_TEMPLATE_LEMBRETE : process.env.WHATSAPP_TEMPLATE_RETORNO;
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && tpl);
}

export async function sendWhatsAppTemplate(kind: "lembrete" | "retorno", phone: string, text: string) {
  const template = kind === "lembrete" ? process.env.WHATSAPP_TEMPLATE_LEMBRETE : process.env.WHATSAPP_TEMPLATE_RETORNO;
  const to = waPhone(phone);
  if (!to) throw new Error("telefone inválido");
  const res = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: template,
        language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "pt_BR" },
        components: [{ type: "body", parameters: [{ type: "text", text: text.slice(0, 1000) }] }],
      },
    }),
  });
  if (!res.ok) throw new Error(`WhatsApp ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

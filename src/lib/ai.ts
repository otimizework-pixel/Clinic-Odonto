import "server-only";
import Anthropic from "@anthropic-ai/sdk";

export const AI_MODEL = "claude-opus-5-5";
/** Se o modelo recusar por política de segurança, a API tenta de novo num modelo alternativo. */
export const FALLBACK_BETA = "server-side-fallback-2026-07-01";

let client: Anthropic | null = null;
export function anthropic() {
  if (!client) client = new Anthropic(); // lê ANTHROPIC_API_KEY do ambiente
  return client;
}

export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

export const SYSTEM_ASSISTANT = `Você é a assistente virtual do sistema Clinic Odonto, usado pela equipe de uma clínica odontológica no Brasil.
Responda sempre em português do Brasil, de forma objetiva e cordial.
Você ajuda com: organização da agenda, rotinas de recepção, textos para pacientes (WhatsApp, e-mail), explicações de tratamentos odontológicos e estéticos em linguagem simples, análise dos indicadores da clínica e planejamento de metas.
Use os dados da clínica fornecidos no contexto quando forem relevantes e não invente números que não estejam nele.
Em dúvidas clínicas, ofereça informação de apoio baseada em boas práticas e lembre que a decisão é do cirurgião-dentista responsável. Não prescreva medicamentos por conta própria.
Trate dados de pacientes como sigilosos (LGPD).`;

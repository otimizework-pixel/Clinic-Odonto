import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { requireMember } from "@/lib/supabase/server";
import { AI_MODEL, FALLBACK_BETA, aiConfigured, anthropic } from "@/lib/ai";
import { ANAMNESE } from "@/lib/anamnese";

export const maxDuration = 60;

/* Esquemas de saída: campos ausentes vêm como null (as saídas estruturadas exigem todos os campos). */
const anamneseShape: Record<string, z.ZodType> = {};
for (const q of ANAMNESE) {
  anamneseShape[q.key] = q.kind === "bool" ? z.boolean().nullable() : z.string().nullable();
  if (q.detail) anamneseShape[q.key + "_detalhe"] = z.string().nullable();
}
const AnamneseOut = z.object(anamneseShape);

const OrcamentoOut = z.object({
  itens: z.array(z.object({
    descricao: z.string().describe("Nome do procedimento, preferindo exatamente um nome do catálogo"),
    dente: z.string().nullable().describe("Número do dente (notação FDI, ex.: 36) ou região; null se não houver"),
    quantidade: z.number().int(),
  })),
  observacoes: z.string().nullable(),
});

const ReceitaOut = z.object({
  itens: z.array(z.object({
    medicamento: z.string().describe("Nome, concentração e forma, ex.: Amoxicilina 500 mg cápsula"),
    posologia: z.string().describe("Como tomar, ex.: 1 cápsula de 8 em 8 horas por 7 dias"),
    quantidade: z.string().nullable(),
  })),
  observacoes: z.string().nullable(),
});

const ProntuarioOut = z.object({
  texto: z.string().describe("Evolução clínica organizada, em linguagem técnica e objetiva"),
  dentes: z.string().nullable().describe("Dentes envolvidos separados por vírgula, ex.: 36, 37"),
});

const Body = z.object({
  tipo: z.enum(["anamnese", "orcamento", "receita", "prontuario"]),
  texto: z.string().min(2).max(8000),
});

const INSTR: Record<z.infer<typeof Body>["tipo"], string> = {
  anamnese: "Preencha a anamnese a partir da fala transcrita do profissional ou do paciente. Use true/false só quando a fala deixar claro; caso contrário null. Não invente informação.",
  orcamento: "Monte a lista de procedimentos do orçamento a partir da fala transcrita. Use o nome do catálogo que melhor corresponder. Um item por dente quando a fala citar vários dentes.",
  receita: "Monte a receita a partir da fala transcrita do cirurgião-dentista. Transcreva exatamente os medicamentos e posologias ditados; não acrescente medicamentos nem altere doses. Se algo estiver ambíguo, deixe isso nas observações.",
  prontuario: "Reescreva a fala transcrita como evolução clínica de prontuário odontológico: objetiva, em terceira pessoa, com procedimentos, materiais, dentes e orientações citados. Não acrescente nada que não tenha sido dito.",
};

export async function POST(req: NextRequest) {
  const auth = await requireMember();
  if (!auth) return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  if (!aiConfigured()) return NextResponse.json({ error: "IA não configurada (ANTHROPIC_API_KEY)" }, { status: 503 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "dados inválidos" }, { status: 400 });
  const { tipo, texto } = parsed.data;

  let contexto = "";
  if (tipo === "orcamento") {
    const { data } = await auth.sb.from("procedures").select("name").eq("active", true).order("name");
    contexto = "\n\nCatálogo de procedimentos da clínica:\n" + (data ?? []).map((p) => "- " + p.name).join("\n");
  }
  const schema = { anamnese: AnamneseOut, orcamento: OrcamentoOut, receita: ReceitaOut, prontuario: ProntuarioOut }[tipo];

  try {
    const response = await anthropic().beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 8000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(schema) },
      system: "Você estrutura ditados de uma clínica odontológica brasileira em dados. Responda em português do Brasil.",
      messages: [{ role: "user", content: `${INSTR[tipo]}${contexto}\n\nTranscrição:\n"""${texto}"""` }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return NextResponse.json({ error: "A IA não conseguiu interpretar o ditado. Tente reformular." }, { status: 422 });
    }
    return NextResponse.json({ data: response.parsed_output });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "Muitas solicitações. Aguarde um instante." }, { status: 429 });
    if (e instanceof Anthropic.APIError) return NextResponse.json({ error: "Falha na IA: " + e.message }, { status: 502 });
    throw e;
  }
}

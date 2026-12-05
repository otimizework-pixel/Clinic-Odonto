"use client";
export type TipoDitado = "anamnese" | "orcamento" | "receita" | "prontuario";

/** Envia a transcrição para a IA estruturar. Lança Error com a mensagem para o usuário. */
export async function estruturar<T>(tipo: TipoDitado, texto: string): Promise<T> {
  const r = await fetch("/api/ia/ditado", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo, texto }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Falha na IA");
  return j.data as T;
}

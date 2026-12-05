import { NextResponse } from "next/server";
import { requireMember } from "@/lib/supabase/server";
import { whatsappConfigured } from "@/lib/whatsapp";

export async function GET() {
  if (!(await requireMember())) return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  return NextResponse.json({
    lembrete: whatsappConfigured("lembrete"),
    retorno: whatsappConfigured("retorno"),
    ia: Boolean(process.env.ANTHROPIC_API_KEY),
    cron: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.CRON_SECRET),
  });
}

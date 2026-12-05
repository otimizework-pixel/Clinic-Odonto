import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { ClinicProvider } from "@/components/ClinicProvider";
import type { Clinic, Member } from "@/lib/types";

export const metadata = { title: "Chamada de pacientes" };

export default async function TvLayout({ children }: { children: React.ReactNode }) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/entrar?next=/tv");
  const { data: me } = await sb.from("members").select("*").eq("user_id", user.id).eq("active", true).maybeSingle();
  if (!me) redirect("/onboarding");
  const { data: clinic } = await sb.from("clinics").select("*").eq("id", me.clinic_id).single();
  return <ClinicProvider clinic={clinic as Clinic} me={me as Member}>{children}</ClinicProvider>;
}

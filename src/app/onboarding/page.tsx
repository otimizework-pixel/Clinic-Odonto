"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { slugify } from "@/lib/format";

export default function Onboarding() {
  const sb = supabaseBrowser();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [f, setF] = useState({ clinic: "", slug: "", name: "", attends: true });
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) { router.replace("/entrar"); return; }
      const { data: joined } = await sb.rpc("accept_invite");
      if (joined) { router.replace("/inicio"); router.refresh(); return; }
      setF((x) => ({ ...x, name: (user.user_metadata?.name as string) || "" }));
      setLoading(false);
    })();
  }, [sb, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    const slug = f.slug || slugify(f.clinic);
    const { error } = await sb.rpc("create_clinic", { p_name: f.clinic, p_slug: slug, p_member_name: f.name, p_attends: f.attends });
    if (error) {
      setErr(error.message.includes("duplicate") ? "Esse endereço já está em uso. Escolha outro." : "Não foi possível criar a clínica: " + error.message);
      return;
    }
    router.replace("/inicio"); router.refresh();
  };

  if (loading) return <div className="pub"><div className="hero"><h1>Carregando…</h1></div></div>;
  return (
    <div className="pub">
      <div className="hero"><img src="/icon.svg" alt="" /><h1 style={{ marginTop: 10 }}>Sua clínica</h1></div>
      <form className="box" onSubmit={submit}>
        {err && <div className="err">{err}</div>}
        <label className="f">Nome da clínica<input required value={f.clinic} onChange={(e) => setF({ ...f, clinic: e.target.value, slug: slugify(e.target.value) })} /></label>
        <label className="f">Endereço do agendamento online
          <input required pattern="[a-z0-9-]{3,40}" value={f.slug} onChange={(e) => setF({ ...f, slug: slugify(e.target.value) })} />
          <span className="small mute">Seus pacientes vão agendar em …/agendar/{f.slug || "sua-clinica"}</span>
        </label>
        <label className="f">Seu nome<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="chk"><input type="checkbox" checked={f.attends} onChange={(e) => setF({ ...f, attends: e.target.checked })} /> Eu também atendo pacientes (apareço na agenda)</label>
        <button className="btn" style={{ width: "100%" }}>Criar clínica</button>
        <p className="small mute" style={{ marginTop: 12 }}>Se você foi convidado por uma clínica, peça ao administrador para conferir se o convite usa este mesmo e-mail.</p>
      </form>
    </div>
  );
}

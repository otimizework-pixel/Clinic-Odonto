"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function Cadastro() {
  const sb = supabaseBrowser();
  const router = useRouter();
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    if (f.password.length < 8) { setErr("A senha precisa ter pelo menos 8 caracteres."); return; }
    setBusy(true);
    const { data, error } = await sb.auth.signUp({
      email: f.email, password: f.password,
      options: { data: { name: f.name }, emailRedirectTo: `${location.origin}/auth/callback?next=/onboarding` },
    });
    setBusy(false);
    if (error) { setErr(error.message.includes("registered") ? "Este e-mail já tem conta. Entre com sua senha." : error.message); return; }
    if (data.session) router.replace("/onboarding");
    else setSent(true);
  };
  return (
    <div className="pub">
      <div className="hero"><img src="/icon.svg" alt="" /><h1 style={{ marginTop: 10 }}>Criar conta</h1></div>
      <form className="box" onSubmit={submit}>
        {sent ? (
          <div className="ok">Enviamos um link de confirmação para <b>{f.email}</b>. Abra o e-mail para continuar.</div>
        ) : (
          <>
            {err && <div className="err">{err}</div>}
            <label className="f">Seu nome<input required value={f.name} onChange={set("name")} autoComplete="name" /></label>
            <label className="f">E-mail<input type="email" required value={f.email} onChange={set("email")} autoComplete="email" /></label>
            <label className="f">Senha (mínimo 8 caracteres)<input type="password" required value={f.password} onChange={set("password")} autoComplete="new-password" /></label>
            <button className="btn" style={{ width: "100%" }} disabled={busy}>{busy ? "Criando…" : "Criar conta"}</button>
          </>
        )}
        <p className="small" style={{ marginTop: 14 }}>Já tem conta? <Link href="/entrar">Entrar</Link></p>
      </form>
    </div>
  );
}

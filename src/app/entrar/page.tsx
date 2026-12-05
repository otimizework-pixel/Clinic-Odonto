"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

function Login() {
  const sb = supabaseBrowser();
  const router = useRouter();
  const next = useSearchParams().get("next") || "/inicio";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    const { error } = await sb.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) { setErr(error.message.includes("confirm") ? "Confirme seu e-mail pelo link que enviamos." : "E-mail ou senha incorretos."); return; }
    router.replace(next.startsWith("/") ? next : "/inicio"); router.refresh();
  };
  const reset = async () => {
    if (!email) { setErr("Digite seu e-mail para receber o link."); return; }
    await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/configuracoes?senha=1` });
    setInfo("Se o e-mail estiver cadastrado, enviamos um link para criar uma nova senha.");
  };
  return (
    <form onSubmit={submit} className="box">
      <h2>Entrar</h2>
      {err && <div className="err">{err}</div>}
      {info && <div className="ok">{info}</div>}
      <label className="f">E-mail<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="f">Senha<input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <button className="btn" style={{ width: "100%" }} disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
      <div className="row" style={{ justifyContent: "space-between", marginTop: 14 }}>
        <button type="button" className="btn ghost sm" onClick={reset}>Esqueci a senha</button>
        <Link href="/cadastro" className="small">Criar conta da clínica</Link>
      </div>
      <p className="small mute" style={{ marginTop: 14 }}>Foi convidado pela clínica? Crie sua conta com o mesmo e-mail do convite.</p>
    </form>
  );
}

export default function Page() {
  return (
    <div className="pub">
      <div className="hero"><img src="/icon.svg" alt="" /><h1 style={{ marginTop: 10 }}>Clinic Odonto</h1></div>
      <Suspense><Login /></Suspense>
    </div>
  );
}

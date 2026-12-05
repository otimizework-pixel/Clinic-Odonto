"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useClinic } from "./ClinicProvider";
import { ROLE_LABEL } from "@/lib/format";

const NAV: { group?: string; href: string; label: string; finance?: boolean }[] = [
  { href: "/inicio", label: "Início" },
  { href: "/agenda", label: "Agenda" },
  { href: "/atendimentos", label: "Painel de atendimentos" },
  { href: "/pacientes", label: "Pacientes" },
  { href: "/retornos", label: "Confirmações e retornos" },
  { group: "Gestão", href: "/financeiro", label: "Financeiro", finance: true },
  { href: "/relatorios", label: "Relatórios e indicadores" },
  { href: "/planejamento", label: "Planejamento e tarefas" },
  { group: "Ferramentas", href: "/simulador", label: "Simulador de tratamentos" },
  { href: "/chat", label: "Chat da equipe" },
  { href: "/assistente", label: "Assistente IA" },
  { href: "/configuracoes", label: "Configurações" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const { clinic, me, sb, canFinance } = useClinic();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const sair = async () => { await sb.auth.signOut(); router.replace("/entrar"); };

  return (
    <div className="app">
      <div className="topbar noprint">
        <button onClick={() => setOpen(true)} aria-label="Abrir menu">≡</button>
        <b>{clinic.name}</b>
      </div>
      <nav className={"side noprint" + (open ? " open" : "")} onClick={() => setOpen(false)} aria-label="Menu principal">
        <div className="brand">
          {clinic.logo_url ? <img src={clinic.logo_url} alt="" /> : <img src="/icon.svg" alt="" />}
          <span>{clinic.name}</span>
        </div>
        {NAV.filter((n) => !n.finance || canFinance).map((n) => (
          <div key={n.href}>
            {n.group && <div className="grp">{n.group}</div>}
            <Link href={n.href} aria-current={path === n.href || path.startsWith(n.href + "/") ? "page" : undefined}>{n.label}</Link>
          </div>
        ))}
        <div className="me">
          <div><b style={{ color: "#fff" }}>{me.name}</b></div>
          <div>{ROLE_LABEL[me.role]}</div>
          <button onClick={sair}>Sair</button>
        </div>
      </nav>
      <main className="main">{children}</main>
    </div>
  );
}

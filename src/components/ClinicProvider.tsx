"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Clinic, Member, Procedure } from "@/lib/types";

interface Ctx {
  sb: SupabaseClient;
  clinic: Clinic;
  me: Member;
  members: Member[];
  procedures: Procedure[];
  reloadTeam: () => Promise<void>;
  reloadClinic: () => Promise<void>;
  toast: (msg: string) => void;
  isAdmin: boolean;
  canFinance: boolean;
}
const ClinicCtx = createContext<Ctx | null>(null);

export function ClinicProvider({ clinic: c0, me: m0, children }: { clinic: Clinic; me: Member; children: React.ReactNode }) {
  const sb = supabaseBrowser();
  const [clinic, setClinic] = useState(c0);
  const [me, setMe] = useState(m0);
  const [members, setMembers] = useState<Member[]>([]);
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const reloadTeam = useCallback(async () => {
    const [{ data: mem }, { data: pro }] = await Promise.all([
      sb.from("members").select("*").order("name"),
      sb.from("procedures").select("*").order("category").order("name"),
    ]);
    if (mem) { setMembers(mem as Member[]); const mine = (mem as Member[]).find((x) => x.id === m0.id); if (mine) setMe(mine); }
    if (pro) setProcedures((pro as Procedure[]).map((p) => ({ ...p, price: Number(p.price) })));
  }, [sb, m0.id]);

  const reloadClinic = useCallback(async () => {
    const { data } = await sb.from("clinics").select("*").eq("id", c0.id).single();
    if (data) setClinic(data as Clinic);
  }, [sb, c0.id]);

  useEffect(() => { reloadTeam(); }, [reloadTeam]);

  const toast = useCallback((m: string) => {
    setMsg(m);
    window.setTimeout(() => setMsg((cur) => (cur === m ? null : cur)), 2600);
  }, []);

  const value = useMemo<Ctx>(() => ({
    sb, clinic, me, members, procedures, reloadTeam, reloadClinic, toast,
    isAdmin: me.role === "admin", canFinance: me.role === "admin" || me.role === "financeiro",
  }), [sb, clinic, me, members, procedures, reloadTeam, reloadClinic, toast]);

  return (
    <ClinicCtx.Provider value={value}>
      <div style={{ ["--brand" as string]: clinic.primary_color }}>{children}</div>
      {msg && <div className="toast" role="status">{msg}</div>}
    </ClinicCtx.Provider>
  );
}

export function useClinic() {
  const v = useContext(ClinicCtx);
  if (!v) throw new Error("useClinic fora do ClinicProvider");
  return v;
}

export const professionals = (members: Member[]) => members.filter((m) => m.active && m.attends);

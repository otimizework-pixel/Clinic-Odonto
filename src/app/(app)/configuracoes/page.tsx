"use client";
import { useEffect, useState } from "react";
import { useClinic } from "@/components/ClinicProvider";
import { Modal } from "@/components/Modal";
import type { Clinic, Member, Procedure, Role } from "@/lib/types";
import { ROLE_LABEL, brl } from "@/lib/format";
import { appUrl } from "@/lib/messages";

const TABS = [["clinica", "Clínica"], ["horarios", "Horários"], ["mensagens", "Mensagens"], ["equipe", "Equipe e acessos"], ["procedimentos", "Procedimentos e preços"], ["perfil", "Meu perfil"], ["links", "Links e integrações"]] as const;
type Tab = (typeof TABS)[number][0];
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export default function ConfigPage() {
  const { isAdmin } = useClinic();
  const [tab, setTab] = useState<Tab>(isAdmin ? "clinica" : "perfil");
  useEffect(() => { if (new URLSearchParams(location.search).get("senha")) setTab("perfil"); }, []);
  const visible = TABS.filter(([k]) => isAdmin || k === "perfil" || k === "links");
  return (
    <>
      <div className="head"><div><h1>Configurações</h1><div className="sub">{isAdmin ? "Personalize a clínica, a equipe e o sistema" : "Somente administradores alteram as configurações da clínica"}</div></div></div>
      <div className="tabs" role="tablist">{visible.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === "clinica" && <ClinicaTab />}
      {tab === "horarios" && <HorariosTab />}
      {tab === "mensagens" && <MensagensTab />}
      {tab === "equipe" && <EquipeTab />}
      {tab === "procedimentos" && <ProcTab />}
      {tab === "perfil" && <PerfilTab />}
      {tab === "links" && <LinksTab />}
    </>
  );
}

function useSaveClinic() {
  const { sb, clinic, reloadClinic, toast } = useClinic();
  return async (patch: Partial<Clinic>) => {
    const { error } = await sb.from("clinics").update(patch).eq("id", clinic.id);
    if (error) toast("Erro: " + error.message); else { toast("Salvo"); reloadClinic(); }
  };
}

function ClinicaTab() {
  const { clinic, sb, toast } = useClinic();
  const save = useSaveClinic();
  const [f, setF] = useState({ name: clinic.name, phone: clinic.phone ?? "", email: clinic.email ?? "", address: clinic.address ?? "", cnpj: clinic.cnpj ?? "", primary_color: clinic.primary_color, timezone: clinic.timezone, online_booking: clinic.online_booking, logo_url: clinic.logo_url ?? "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const upload = async (file: File) => {
    if (file.size > 2_000_000) { toast("Use uma imagem de até 2 MB"); return; }
    const path = `${clinic.id}/logo-${Date.now()}.${file.name.split(".").pop() || "png"}`;
    const { error } = await sb.storage.from("clinic").upload(path, file, { upsert: true, contentType: file.type });
    if (error) { toast("Erro no envio: " + error.message); return; }
    const { data } = sb.storage.from("clinic").getPublicUrl(path);
    setF({ ...f, logo_url: data.publicUrl });
  };
  return (
    <div className="card">
      <div className="g2">
        <label className="f">Nome da clínica<input value={f.name} onChange={set("name")} /></label>
        <label className="f">CNPJ<input value={f.cnpj} onChange={set("cnpj")} /></label>
        <label className="f">Telefone / WhatsApp<input value={f.phone} onChange={set("phone")} /></label>
        <label className="f">E-mail<input type="email" value={f.email} onChange={set("email")} /></label>
      </div>
      <label className="f">Endereço<input value={f.address} onChange={set("address")} /></label>
      <div className="g2">
        <label className="f">Logotipo
          <div className="row">
            {f.logo_url && <img src={f.logo_url} alt="" style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 10, border: "1px solid var(--line)" }} />}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </div>
        </label>
        <label className="f">Cor principal<div className="row"><input type="color" value={f.primary_color} onChange={set("primary_color")} /><span className="small mute">Usada no menu, botões e páginas dos pacientes</span></div></label>
        <label className="f">Fuso horário
          <select value={f.timezone} onChange={set("timezone")}>
            {["America/Sao_Paulo", "America/Manaus", "America/Cuiaba", "America/Belem", "America/Fortaleza", "America/Recife", "America/Bahia", "America/Porto_Velho", "America/Rio_Branco", "America/Noronha"].map((z) => <option key={z}>{z}</option>)}
          </select>
        </label>
      </div>
      <label className="chk"><input type="checkbox" checked={f.online_booking} onChange={(e) => setF({ ...f, online_booking: e.target.checked })} /> Permitir agendamento online pelos pacientes</label>
      <button className="btn" onClick={() => save({ ...f, logo_url: f.logo_url || null })}>Salvar</button>
    </div>
  );
}

function HorariosTab() {
  const { clinic } = useClinic();
  const save = useSaveClinic();
  const [hours, setHours] = useState<Record<string, [string, string] | null>>(() => Object.fromEntries(DIAS.map((_, i) => [String(i), clinic.settings.hours[String(i)] ?? null])));
  const [lunch, setLunch] = useState<[string, string] | null>(clinic.settings.lunch ?? null);
  const [slot, setSlot] = useState(clinic.settings.slot_minutes);
  const go = () => {
    const h = Object.fromEntries(Object.entries(hours).filter(([, v]) => v)) as Record<string, [string, string]>;
    save({ settings: { ...clinic.settings, hours: h, lunch, slot_minutes: slot } });
  };
  return (
    <div className="card">
      <p className="small mute">Esses horários definem os horários livres da agenda inteligente e do agendamento online.</p>
      {DIAS.map((d, i) => {
        const v = hours[String(i)];
        return (
          <div className="row" key={d} style={{ marginBottom: 8 }}>
            <label className="chk" style={{ margin: 0, width: 130 }}><input type="checkbox" checked={!!v} onChange={(e) => setHours({ ...hours, [i]: e.target.checked ? ["08:00", "18:00"] : null })} /> {d}</label>
            {v && <>
              <input type="time" value={v[0]} onChange={(e) => setHours({ ...hours, [i]: [e.target.value, v[1]] })} style={{ width: "auto" }} aria-label={`${d} abertura`} />
              <span>às</span>
              <input type="time" value={v[1]} onChange={(e) => setHours({ ...hours, [i]: [v[0], e.target.value] })} style={{ width: "auto" }} aria-label={`${d} fechamento`} />
            </>}
            {!v && <span className="small mute">Fechado</span>}
          </div>
        );
      })}
      <div className="row" style={{ margin: "12px 0" }}>
        <label className="chk" style={{ margin: 0, width: 130 }}><input type="checkbox" checked={!!lunch} onChange={(e) => setLunch(e.target.checked ? ["12:00", "13:00"] : null)} /> Intervalo</label>
        {lunch && <><input type="time" value={lunch[0]} onChange={(e) => setLunch([e.target.value, lunch[1]])} style={{ width: "auto" }} /><span>às</span><input type="time" value={lunch[1]} onChange={(e) => setLunch([lunch[0], e.target.value])} style={{ width: "auto" }} /></>}
      </div>
      <label className="f" style={{ maxWidth: 260 }}>Duração padrão do horário (min)
        <select value={slot} onChange={(e) => setSlot(Number(e.target.value))}>{[15, 20, 30, 40, 45, 60].map((n) => <option key={n} value={n}>{n}</option>)}</select>
      </label>
      <button className="btn" onClick={go}>Salvar horários</button>
    </div>
  );
}

function MensagensTab() {
  const { clinic } = useClinic();
  const save = useSaveClinic();
  const [f, setF] = useState({ msg_confirmacao: clinic.settings.msg_confirmacao, msg_retorno: clinic.settings.msg_retorno, msg_receita: clinic.settings.msg_receita, return_months: clinic.settings.return_months });
  return (
    <div className="card">
      <p className="small mute">Variáveis: {"{paciente}"} (primeiro nome), {"{clinica}"}, {"{data}"}, {"{hora}"}, {"{link}"} (confirmação, agendamento ou receita).</p>
      <label className="f">Lembrete de confirmação<textarea rows={3} value={f.msg_confirmacao} onChange={(e) => setF({ ...f, msg_confirmacao: e.target.value })} /></label>
      <label className="f">Convite de retorno<textarea rows={3} value={f.msg_retorno} onChange={(e) => setF({ ...f, msg_retorno: e.target.value })} /></label>
      <label className="f">Envio de receita<textarea rows={2} value={f.msg_receita} onChange={(e) => setF({ ...f, msg_receita: e.target.value })} /></label>
      <label className="f" style={{ maxWidth: 260 }}>Alertar retorno após (meses sem visita)<input type="number" min={1} max={24} value={f.return_months} onChange={(e) => setF({ ...f, return_months: Number(e.target.value) })} /></label>
      <button className="btn" onClick={() => save({ settings: { ...clinic.settings, ...f } })}>Salvar mensagens</button>
    </div>
  );
}

interface Invite { id: string; email: string; name: string; role: Role; attends: boolean }
function EquipeTab() {
  const { sb, clinic, members, me, reloadTeam, toast } = useClinic();
  const [invites, setInvites] = useState<Invite[]>([]);
  const [edit, setEdit] = useState<Member | null>(null);
  const [inv, setInv] = useState({ name: "", email: "", role: "recepcao" as Role, attends: false });
  const loadInv = async () => { const { data } = await sb.from("invites").select("*").order("created_at"); setInvites((data as Invite[]) ?? []); };
  useEffect(() => { loadInv(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await sb.from("invites").insert({ clinic_id: clinic.id, ...inv, email: inv.email.trim().toLowerCase() });
    if (error) { toast(error.message.includes("duplicate") ? "Esse e-mail já foi convidado" : error.message); return; }
    toast("Convite registrado"); setInv({ name: "", email: "", role: "recepcao", attends: false }); loadInv();
  };
  const signupLink = `${appUrl()}/cadastro`;
  return (
    <>
      <div className="card">
        <h2>Convidar pessoa</h2>
        <p className="small mute">Usuários ilimitados. A pessoa cria a conta em <b>{signupLink}</b> com o mesmo e-mail e entra automaticamente na clínica.</p>
        <form onSubmit={invite} className="g2">
          <label className="f">Nome<input required value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} /></label>
          <label className="f">E-mail<input required type="email" value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} /></label>
          <label className="f">Perfil de acesso<select value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value as Role })}>{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="chk" style={{ alignSelf: "end" }}><input type="checkbox" checked={inv.attends} onChange={(e) => setInv({ ...inv, attends: e.target.checked })} /> Atende pacientes (aparece na agenda)</label>
          <div><button className="btn">Convidar</button></div>
        </form>
        {invites.length > 0 && <>
          <h3 style={{ marginTop: 10 }}>Convites pendentes</h3>
          {invites.map((i) => <div key={i.id} className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}><span>{i.name} · {i.email} · {ROLE_LABEL[i.role]}</span><button className="btn danger sm" onClick={async () => { await sb.from("invites").delete().eq("id", i.id); loadInv(); }}>Cancelar</button></div>)}
        </>}
      </div>
      <div className="card">
        <h2>Equipe ({members.filter((m) => m.active).length} ativos)</h2>
        <div className="scroll"><table className="stack">
          <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Agenda</th><th>Situação</th><th /></tr></thead>
          <tbody>{members.map((m) => (
            <tr key={m.id}>
              <td data-l="Nome"><i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 5, background: m.color, marginRight: 6 }} />{m.name}{m.cro && <span className="small mute"> · CRO {m.cro}</span>}</td>
              <td data-l="E-mail">{m.email}</td><td data-l="Perfil">{ROLE_LABEL[m.role]}</td>
              <td data-l="Agenda">{m.attends ? "Atende" : "—"}</td>
              <td data-l="Situação">{m.active ? <span className="chip on">ativo</span> : <span className="chip off">inativo</span>}</td>
              <td data-l="">{m.id !== me.id && <button className="btn ghost sm" onClick={() => setEdit(m)}>Editar</button>}</td>
            </tr>
          ))}</tbody>
        </table></div>
        <p className="small mute">Perfis: Administrador (tudo), Dentista e Recepção (agenda, pacientes, clínico), Financeiro (inclui o módulo financeiro). Só administradores e financeiro veem valores do caixa.</p>
      </div>
      {edit && <MemberModal m={edit} onClose={() => setEdit(null)} onSaved={reloadTeam} />}
    </>
  );
}

function MemberModal({ m, onClose, onSaved }: { m: Member; onClose: () => void; onSaved: () => void }) {
  const { sb, toast } = useClinic();
  const [f, setF] = useState({ name: m.name, role: m.role, attends: m.attends, active: m.active, color: m.color, cro: m.cro ?? "", specialty: m.specialty ?? "" });
  const save = async () => {
    const { error } = await sb.from("members").update(f).eq("id", m.id);
    if (error) toast(error.message); else { onSaved(); onClose(); }
  };
  return (
    <Modal title={m.name} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn" onClick={save}>Salvar</button></>}>
      <div className="g2">
        <label className="f">Nome<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="f">Perfil<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="f">CRO<input value={f.cro} onChange={(e) => setF({ ...f, cro: e.target.value })} /></label>
        <label className="f">Especialidade<input value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })} /></label>
        <label className="f">Cor na agenda<input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></label>
      </div>
      <label className="chk"><input type="checkbox" checked={f.attends} onChange={(e) => setF({ ...f, attends: e.target.checked })} /> Atende pacientes (aparece na agenda e no agendamento online)</label>
      <label className="chk"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Acesso ativo (desmarque para bloquear o acesso)</label>
    </Modal>
  );
}

function ProcTab() {
  const { sb, clinic, procedures, reloadTeam, toast } = useClinic();
  const [edit, setEdit] = useState<Partial<Procedure> | null>(null);
  const [q, setQ] = useState("");
  const save = async () => {
    if (!edit?.name) return;
    const row = { clinic_id: clinic.id, name: edit.name, category: edit.category || "Clínico geral", price: Number(edit.price ?? 0), duration_min: Number(edit.duration_min ?? 30), active: edit.active ?? true };
    const { error } = edit.id ? await sb.from("procedures").update(row).eq("id", edit.id) : await sb.from("procedures").insert(row);
    if (error) toast(error.message); else { setEdit(null); reloadTeam(); }
  };
  const list = procedures.filter((p) => (p.name + p.category).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="card">
      <div className="row" style={{ marginBottom: 10 }}>
        <input className="grow" placeholder="Buscar procedimento" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn coral" onClick={() => setEdit({ active: true, duration_min: 30, price: 0 })}>+ Procedimento</button>
      </div>
      <div className="scroll"><table className="stack">
        <thead><tr><th>Procedimento</th><th>Categoria</th><th className="num">Preço</th><th className="num">Duração</th><th /></tr></thead>
        <tbody>{list.map((p) => (
          <tr key={p.id} style={{ opacity: p.active ? 1 : 0.5 }}>
            <td data-l="Procedimento">{p.name}</td><td data-l="Categoria">{p.category}</td>
            <td data-l="Preço" className="num">{brl(p.price)}</td><td data-l="Duração" className="num">{p.duration_min} min</td>
            <td data-l=""><button className="btn ghost sm" onClick={() => setEdit(p)}>Editar</button></td>
          </tr>
        ))}</tbody>
      </table></div>
      {edit && (
        <Modal title={edit.id ? "Editar procedimento" : "Novo procedimento"} onClose={() => setEdit(null)} footer={<><button className="btn ghost" onClick={() => setEdit(null)}>Cancelar</button><button className="btn" onClick={save}>Salvar</button></>}>
          <label className="f">Nome<input value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
          <div className="g3">
            <label className="f">Categoria<input value={edit.category ?? ""} onChange={(e) => setEdit({ ...edit, category: e.target.value })} /></label>
            <label className="f">Preço (R$)<input type="number" min={0} step="0.01" value={edit.price ?? 0} onChange={(e) => setEdit({ ...edit, price: Number(e.target.value) })} /></label>
            <label className="f">Duração (min)<input type="number" min={5} step={5} value={edit.duration_min ?? 30} onChange={(e) => setEdit({ ...edit, duration_min: Number(e.target.value) })} /></label>
          </div>
          <label className="chk"><input type="checkbox" checked={edit.active ?? true} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Ativo</label>
        </Modal>
      )}
    </div>
  );
}

function PerfilTab() {
  const { sb, me, reloadTeam, toast } = useClinic();
  const [f, setF] = useState({ name: me.name, cro: me.cro ?? "", specialty: me.specialty ?? "", color: me.color });
  const [pw, setPw] = useState("");
  const save = async () => {
    const { error } = await sb.rpc("update_my_profile", { p_name: f.name, p_cro: f.cro || null, p_specialty: f.specialty || null, p_color: f.color });
    if (error) toast(error.message); else { toast("Perfil salvo"); reloadTeam(); }
  };
  const changePw = async () => {
    if (pw.length < 8) { toast("A senha precisa ter pelo menos 8 caracteres"); return; }
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) toast(error.message); else { toast("Senha alterada"); setPw(""); }
  };
  return (
    <div className="g2" style={{ alignItems: "start" }}>
      <div className="card">
        <h2>Meu perfil</h2>
        <label className="f">Nome (aparece nas receitas)<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <div className="g2">
          <label className="f">CRO<input value={f.cro} onChange={(e) => setF({ ...f, cro: e.target.value })} placeholder="SP-12345" /></label>
          <label className="f">Especialidade<input value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })} /></label>
        </div>
        <label className="f">Minha cor na agenda<input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></label>
        <button className="btn" onClick={save}>Salvar</button>
      </div>
      <div className="card">
        <h2>Senha</h2>
        <label className="f">Nova senha<input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <button className="btn" onClick={changePw}>Alterar senha</button>
        <p className="small mute" style={{ marginTop: 10 }}>E-mail: {me.email}</p>
      </div>
    </div>
  );
}

function LinksTab() {
  const { clinic, toast } = useClinic();
  const [st, setSt] = useState<{ lembrete: boolean; retorno: boolean; ia: boolean; cron: boolean } | null>(null);
  useEffect(() => { fetch("/api/whatsapp/status").then((r) => r.json()).then(setSt).catch(() => {}); }, []);
  const links: [string, string, string][] = [
    ["Agendamento online", `${appUrl()}/agendar/${clinic.slug}`, "Coloque no Instagram, Google Meu Negócio e site."],
    ["Check-in na recepção", `${appUrl()}/checkin/${clinic.slug}`, "Abra num tablet na recepção: o paciente digita o celular e faz o próprio check-in."],
    ["Tela de chamada (TV)", `${appUrl()}/tv`, "Abra na TV da sala de espera com um usuário da clínica."],
  ];
  const copy = async (u: string) => { try { await navigator.clipboard.writeText(u); toast("Link copiado"); } catch { toast(u); } };
  const Item = ({ ok, label }: { ok?: boolean; label: string }) => <div className="row" style={{ marginBottom: 6 }}><span className={"chip " + (ok ? "on" : "off")}>{ok ? "ativo" : "desligado"}</span>{label}</div>;
  return (
    <div className="g2" style={{ alignItems: "start" }}>
      <div className="card">
        <h2>Links da clínica</h2>
        {links.map(([l, u, d]) => (
          <div key={l} style={{ marginBottom: 14 }}>
            <b>{l}</b><div className="small mute">{d}</div>
            <div className="row" style={{ marginTop: 4 }}><code className="small grow" style={{ overflowWrap: "anywhere" }}>{u}</code><button className="btn ghost sm" onClick={() => copy(u)}>Copiar</button><a className="btn ghost sm" href={u} target="_blank" rel="noreferrer">Abrir</a></div>
          </div>
        ))}
      </div>
      <div className="card">
        <h2>Integrações</h2>
        {!st ? <p className="mute">Verificando…</p> : <>
          <Item ok={st.ia} label="Inteligência artificial (assistente, ditado por voz organizado, explicações)" />
          <Item ok={st.lembrete && st.cron} label="Lembretes automáticos por WhatsApp" />
          <Item ok={st.retorno && st.cron} label="Alertas de retorno automáticos por WhatsApp" />
        </>}
        <p className="small mute" style={{ marginTop: 10 }}>As integrações são ligadas nas variáveis de ambiente do projeto na Vercel (veja o README). Sem elas, o sistema funciona e o envio por WhatsApp é feito com um clique pela equipe.</p>
      </div>
    </div>
  );
}

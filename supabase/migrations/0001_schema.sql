-- Clinic Odonto — esquema completo do banco (Supabase / Postgres)
-- Multi-clínica: toda tabela tem clinic_id e é protegida por RLS.

create extension if not exists pgcrypto;

-- ───────────────────────── Clínicas e equipe ─────────────────────────

create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  phone text,
  email text,
  address text,
  cnpj text,
  logo_url text,
  primary_color text not null default '#0b3c5d',
  timezone text not null default 'America/Sao_Paulo',
  online_booking boolean not null default true,
  -- horários: {"1":["08:00","18:00"], ...} (0=domingo), duração do horário, meses de retorno, textos das mensagens
  settings jsonb not null default jsonb_build_object(
    'hours', jsonb_build_object('1', jsonb_build_array('08:00','18:00'), '2', jsonb_build_array('08:00','18:00'),
                                '3', jsonb_build_array('08:00','18:00'), '4', jsonb_build_array('08:00','18:00'),
                                '5', jsonb_build_array('08:00','18:00'), '6', jsonb_build_array('08:00','12:00')),
    'lunch', jsonb_build_array('12:00','13:00'),
    'slot_minutes', 30,
    'return_months', 6,
    'msg_confirmacao', 'Olá {paciente}! Lembrete da sua consulta na {clinica} em {data} às {hora}. Confirme ou cancele aqui: {link}',
    'msg_retorno', 'Olá {paciente}! Já faz um tempo desde sua última visita à {clinica}. Que tal agendar seu retorno? {link}',
    'msg_receita', 'Olá {paciente}! Segue sua receita da {clinica}: {link}'
  ),
  created_at timestamptz not null default now()
);

create type public.member_role as enum ('admin', 'dentista', 'recepcao', 'financeiro');

create table public.members (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid unique references auth.users(id) on delete set null,
  name text not null,
  email text not null,
  role public.member_role not null default 'recepcao',
  cro text,
  specialty text,
  color text not null default '#3b8fd1',
  attends boolean not null default false, -- aparece na agenda como profissional
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.members (clinic_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  email text not null,
  name text not null,
  role public.member_role not null default 'recepcao',
  attends boolean not null default false,
  created_at timestamptz not null default now(),
  unique (clinic_id, email)
);

-- Funções auxiliares usadas pelas políticas (security definer evita recursão no RLS)
create or replace function public.my_clinic() returns uuid
language sql stable security definer set search_path = public as $$
  select clinic_id from public.members where user_id = auth.uid() and active limit 1
$$;

create or replace function public.my_member() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.members where user_id = auth.uid() and active limit 1
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.members where user_id = auth.uid() and active and role = 'admin')
$$;

create or replace function public.can_finance() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.members where user_id = auth.uid() and active and role in ('admin','financeiro'))
$$;

-- ───────────────────────── Pacientes e clínico ─────────────────────────

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  cpf text,
  birth_date date,
  gender text,
  phone text,
  email text,
  address text,
  insurance text default 'Particular',
  insurance_number text,
  alerts text, -- alergias, condições, medicações
  notes text,
  tags text[] not null default '{}',
  last_visit date,
  last_return_alert date,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.patients (clinic_id, name);
create index on public.patients (clinic_id, phone);

create table public.anamneses (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  answers jsonb not null default '{}',
  created_by uuid references public.members(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.anamneses (patient_id, created_at desc);

create table public.odontograms (
  patient_id uuid primary key references public.patients(id) on delete cascade,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  -- {"16": {"status":"carie","faces":["O","M"],"note":"..."}}
  teeth jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.clinical_records (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  professional_id uuid references public.members(id) on delete set null,
  appointment_id uuid,
  content text not null,
  teeth text,
  created_at timestamptz not null default now()
);
create index on public.clinical_records (patient_id, created_at desc);

create table public.procedures (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  category text not null default 'Clínico geral',
  price numeric(12,2) not null default 0,
  duration_min int not null default 30,
  active boolean not null default true
);
create index on public.procedures (clinic_id);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  professional_id uuid references public.members(id) on delete set null,
  title text not null default 'Plano de tratamento',
  status text not null default 'aberto' check (status in ('aberto','aprovado','recusado','concluido')),
  discount numeric(12,2) not null default 0,
  installments int not null default 1 check (installments between 1 and 48),
  notes text,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.budgets (clinic_id, status);

create table public.budget_items (
  id uuid primary key default gen_random_uuid(),
  budget_id uuid not null references public.budgets(id) on delete cascade,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  procedure_id uuid references public.procedures(id) on delete set null,
  description text not null,
  tooth text,
  price numeric(12,2) not null default 0,
  done boolean not null default false,
  done_at timestamptz
);
create index on public.budget_items (budget_id);

create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  professional_id uuid references public.members(id) on delete set null,
  kind text not null default 'receita' check (kind in ('receita','atestado','orientacao')),
  -- [{"medicamento":"Amoxicilina 500mg","posologia":"1 cápsula de 8/8h por 7 dias","quantidade":"21 cápsulas"}]
  items jsonb not null default '[]',
  notes text,
  public_token uuid not null default gen_random_uuid() unique,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.prescriptions (patient_id, created_at desc);

-- ───────────────────────── Agenda e atendimentos ─────────────────────────

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete set null,
  professional_id uuid references public.members(id) on delete set null,
  guest_name text,  -- agendamento online de quem ainda não é paciente
  guest_phone text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  procedure text,
  status text not null default 'agendado' check (status in
    ('agendado','confirmado','chegou','em_atendimento','atendido','faltou','cancelado')),
  source text not null default 'interno' check (source in ('interno','online')),
  notes text,
  room text,
  confirm_token uuid not null default gen_random_uuid() unique,
  reminder_sent_at timestamptz,
  confirmed_at timestamptz,
  checked_in_at timestamptz,
  called_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index on public.appointments (clinic_id, starts_at);
create index on public.appointments (patient_id);

-- ───────────────────────── Financeiro ─────────────────────────

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  type text not null check (type in ('receita','despesa')),
  category text not null default 'Tratamentos',
  description text not null,
  amount numeric(12,2) not null check (amount >= 0),
  due_date date not null default current_date,
  paid_at date,
  method text, -- pix, dinheiro, cartão, boleto, convênio
  patient_id uuid references public.patients(id) on delete set null,
  budget_id uuid references public.budgets(id) on delete set null,
  installment text, -- "2/6"
  created_at timestamptz not null default now()
);
create index on public.transactions (clinic_id, due_date);

-- ───────────────────────── Equipe, planejamento e comunicação ─────────────────────────

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  channel text not null default 'geral',
  author_id uuid references public.members(id) on delete set null,
  content text not null check (length(content) <= 4000),
  created_at timestamptz not null default now()
);
create index on public.messages (clinic_id, channel, created_at desc);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  title text not null,
  metric text not null default 'manual' check (metric in ('faturamento','novos_pacientes','consultas_atendidas','orcamentos_aprovados','manual')),
  target numeric(14,2) not null,
  manual_value numeric(14,2) not null default 0,
  period_start date not null,
  period_end date not null,
  created_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete set null,
  title text not null,
  description text,
  status text not null default 'a_fazer' check (status in ('a_fazer','fazendo','feito')),
  priority text not null default 'media' check (priority in ('baixa','media','alta')),
  assignee_id uuid references public.members(id) on delete set null,
  due_date date,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  kind text not null check (kind in ('confirmacao','retorno','receita','outro')),
  channel text not null default 'whatsapp',
  patient_id uuid references public.patients(id) on delete set null,
  appointment_id uuid references public.appointments(id) on delete set null,
  to_phone text,
  body text,
  status text not null default 'enviado' check (status in ('enviado','falhou','manual')),
  error text,
  created_at timestamptz not null default now()
);
create index on public.notifications (clinic_id, created_at desc);

create table public.simulations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete set null,
  kind text not null,
  params jsonb not null default '{}',
  total numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

-- ───────────────────────── Segurança (RLS) ─────────────────────────

alter table public.clinics enable row level security;
alter table public.members enable row level security;
alter table public.invites enable row level security;

create policy clinic_read on public.clinics for select using (id = public.my_clinic());
create policy clinic_update on public.clinics for update using (id = public.my_clinic() and public.is_admin());

create policy members_read on public.members for select using (clinic_id = public.my_clinic());
create policy members_admin on public.members for all
  using (clinic_id = public.my_clinic() and public.is_admin())
  with check (clinic_id = public.my_clinic() and public.is_admin());
-- Cada pessoa edita só os próprios dados de perfil (nunca o papel nem a clínica)
create or replace function public.update_my_profile(p_name text, p_cro text, p_specialty text, p_color text)
returns void language sql volatile security definer set search_path = public as $$
  update public.members set name = coalesce(nullif(trim(p_name), ''), name), cro = p_cro,
         specialty = p_specialty, color = coalesce(p_color, color)
   where user_id = auth.uid()
$$;
grant execute on function public.update_my_profile(text, text, text, text) to authenticated;

create policy invites_admin on public.invites for all
  using (clinic_id = public.my_clinic() and public.is_admin())
  with check (clinic_id = public.my_clinic() and public.is_admin());

-- Tabelas de uso geral da equipe
do $$
declare t text;
begin
  foreach t in array array['patients','anamneses','odontograms','clinical_records','procedures','budgets',
                           'budget_items','prescriptions','appointments','messages','goals','tasks',
                           'notifications','simulations']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy team_all on public.%I for all using (clinic_id = public.my_clinic()) with check (clinic_id = public.my_clinic())', t);
  end loop;
end $$;

-- Financeiro: apenas administradores e financeiro
alter table public.transactions enable row level security;
create policy finance_all on public.transactions for all
  using (clinic_id = public.my_clinic() and public.can_finance())
  with check (clinic_id = public.my_clinic() and public.can_finance());

-- Mensagens: cada um edita/apaga só as próprias
drop policy team_all on public.messages;
create policy msg_read on public.messages for select using (clinic_id = public.my_clinic());
create policy msg_insert on public.messages for insert with check (clinic_id = public.my_clinic() and author_id = public.my_member());
create policy msg_delete on public.messages for delete using (clinic_id = public.my_clinic() and (author_id = public.my_member() or public.is_admin()));

-- ───────────────────────── Gatilhos ─────────────────────────

-- Ao concluir um atendimento, atualiza a última visita do paciente
create or replace function public.touch_last_visit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'atendido' and new.patient_id is not null and (old.status is distinct from 'atendido') then
    update public.patients set last_visit = (new.starts_at at time zone (select timezone from public.clinics where id = new.clinic_id))::date
     where id = new.patient_id and (last_visit is null or last_visit < (new.starts_at)::date);
  end if;
  return new;
end $$;
create trigger appointments_last_visit after insert or update of status on public.appointments
  for each row execute function public.touch_last_visit();

-- Procedimentos padrão para cada clínica nova
create or replace function public.seed_procedures() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.procedures (clinic_id, name, category, price, duration_min) values
    (new.id, 'Avaliação / consulta inicial', 'Clínico geral', 0, 30),
    (new.id, 'Profilaxia (limpeza)', 'Prevenção', 180, 45),
    (new.id, 'Aplicação de flúor', 'Prevenção', 80, 15),
    (new.id, 'Restauração em resina (1 face)', 'Dentística', 220, 45),
    (new.id, 'Restauração em resina (2+ faces)', 'Dentística', 320, 60),
    (new.id, 'Tratamento de canal — anterior', 'Endodontia', 700, 90),
    (new.id, 'Tratamento de canal — molar', 'Endodontia', 1100, 120),
    (new.id, 'Extração simples', 'Cirurgia', 250, 45),
    (new.id, 'Extração de siso', 'Cirurgia', 600, 60),
    (new.id, 'Raspagem periodontal (por quadrante)', 'Periodontia', 250, 45),
    (new.id, 'Clareamento em consultório', 'Estética', 1200, 90),
    (new.id, 'Clareamento caseiro (moldeiras)', 'Estética', 800, 30),
    (new.id, 'Lente de contato dental (por dente)', 'Estética', 1800, 60),
    (new.id, 'Faceta em resina (por dente)', 'Estética', 600, 60),
    (new.id, 'Coroa de porcelana', 'Prótese', 1800, 60),
    (new.id, 'Implante unitário', 'Implantodontia', 3500, 90),
    (new.id, 'Protocolo sobre implantes (arcada)', 'Implantodontia', 25000, 180),
    (new.id, 'Aparelho fixo metálico — instalação', 'Ortodontia', 600, 60),
    (new.id, 'Aparelho fixo estético — instalação', 'Ortodontia', 1500, 60),
    (new.id, 'Manutenção ortodôntica (mensal)', 'Ortodontia', 200, 30),
    (new.id, 'Alinhadores transparentes (tratamento)', 'Ortodontia', 9000, 60),
    (new.id, 'Toxina botulínica (por região)', 'Harmonização', 700, 30),
    (new.id, 'Preenchimento com ácido hialurônico (1 ml)', 'Harmonização', 1300, 45),
    (new.id, 'Bioestimulador de colágeno (sessão)', 'Harmonização', 2200, 45);
  return new;
end $$;
create trigger clinics_seed_procedures after insert on public.clinics
  for each row execute function public.seed_procedures();

-- ───────────────────────── Cadastro e convites ─────────────────────────

create or replace function public.create_clinic(p_name text, p_slug text, p_member_name text, p_attends boolean default true)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_clinic uuid; v_email text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if exists(select 1 from public.members where user_id = auth.uid()) then raise exception 'already_member'; end if;
  select email into v_email from auth.users where id = auth.uid();
  insert into public.clinics (name, slug) values (p_name, p_slug) returning id into v_clinic;
  insert into public.members (clinic_id, user_id, name, email, role, attends)
    values (v_clinic, auth.uid(), p_member_name, coalesce(v_email, ''), 'admin', p_attends);
  return v_clinic;
end $$;

create or replace function public.accept_invite() returns uuid
language plpgsql security definer set search_path = public as $$
declare v_email text; v_inv public.invites;
begin
  if auth.uid() is null then return null; end if;
  if exists(select 1 from public.members where user_id = auth.uid()) then
    return (select clinic_id from public.members where user_id = auth.uid());
  end if;
  select lower(email) into v_email from auth.users where id = auth.uid();
  select * into v_inv from public.invites where lower(email) = v_email order by created_at desc limit 1;
  if v_inv.id is null then return null; end if;
  insert into public.members (clinic_id, user_id, name, email, role, attends)
    values (v_inv.clinic_id, auth.uid(), v_inv.name, v_email, v_inv.role, v_inv.attends);
  delete from public.invites where id = v_inv.id;
  return v_inv.clinic_id;
end $$;

-- ───────────────────────── Agenda inteligente: horários livres ─────────────────────────

create or replace function public.slots_for(p_clinic uuid, p_day date, p_professional uuid, p_duration int default null)
returns table (starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  c public.clinics; v_hours jsonb; v_lunch jsonb; v_step int; v_dur int; v_open time; v_close time; t time;
  v_start timestamptz; v_end timestamptz;
begin
  select * into c from public.clinics where id = p_clinic;
  if c.id is null then return; end if;
  v_hours := c.settings->'hours'->(extract(dow from p_day)::int)::text;
  if v_hours is null or jsonb_array_length(v_hours) < 2 then return; end if;
  v_lunch := c.settings->'lunch';
  v_step := coalesce((c.settings->>'slot_minutes')::int, 30);
  v_dur := coalesce(p_duration, v_step);
  v_open := (v_hours->>0)::time; v_close := (v_hours->>1)::time;
  t := v_open;
  while t + make_interval(mins => v_dur) <= v_close and t >= v_open loop
    v_start := (p_day + t) at time zone c.timezone;
    v_end := v_start + make_interval(mins => v_dur);
    if not (v_lunch is not null and jsonb_array_length(v_lunch) = 2
            and t < (v_lunch->>1)::time and t + make_interval(mins => v_dur) > (v_lunch->>0)::time)
       and v_start > now()
       and not exists (
         select 1 from public.appointments a
          where a.clinic_id = p_clinic
            and (p_professional is null or a.professional_id = p_professional)
            and a.status not in ('cancelado','faltou')
            and a.starts_at < v_end and a.ends_at > v_start)
    then
      starts_at := v_start; ends_at := v_end; return next;
    end if;
    t := t + make_interval(mins => v_step);
  end loop;
end $$;
revoke all on function public.slots_for(uuid, date, uuid, int) from public, anon;

-- Versão para a equipe (usa a clínica do usuário)
create or replace function public.free_slots(p_day date, p_professional uuid default null, p_duration int default null)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select * from public.slots_for(public.my_clinic(), p_day, p_professional, p_duration)
$$;
grant execute on function public.free_slots(date, uuid, int) to authenticated;

-- ───────────────────────── Funções públicas (sem login) ─────────────────────────

create or replace function public.public_clinic(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'phone', c.phone, 'address', c.address, 'logo_url', c.logo_url,
    'primary_color', c.primary_color, 'online_booking', c.online_booking,
    'slot_minutes', coalesce((c.settings->>'slot_minutes')::int, 30),
    'professionals', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'specialty', m.specialty) order by m.name)
                                 from public.members m where m.clinic_id = c.id and m.active and m.attends), '[]'::jsonb))
  from public.clinics c where c.slug = p_slug
$$;

create or replace function public.public_slots(p_slug text, p_day date, p_professional uuid)
returns table (starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_clinic uuid;
begin
  select id into v_clinic from public.clinics where slug = p_slug and online_booking;
  if v_clinic is null or p_day > current_date + 90 then return; end if;
  if not exists (select 1 from public.members where id = p_professional and clinic_id = v_clinic and active and attends) then return; end if;
  return query select * from public.slots_for(v_clinic, p_day, p_professional, null);
end $$;

create or replace function public.public_book(p_slug text, p_starts_at timestamptz, p_professional uuid,
                                              p_name text, p_phone text, p_procedure text)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare v_clinic uuid; v_end timestamptz; v_patient uuid; v_id uuid; v_digits text;
begin
  select id into v_clinic from public.clinics where slug = p_slug and online_booking;
  if v_clinic is null then raise exception 'clinica_indisponivel'; end if;
  v_digits := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(trim(coalesce(p_name, ''))) < 3 or length(v_digits) < 10 then raise exception 'dados_invalidos'; end if;
  select s.ends_at into v_end from public.slots_for(v_clinic, (p_starts_at at time zone (select timezone from public.clinics where id = v_clinic))::date, p_professional, null) s
   where s.starts_at = p_starts_at;
  if v_end is null then raise exception 'horario_indisponivel'; end if;
  -- limite simples contra abuso: 3 pedidos por telefone por dia
  if (select count(*) from public.appointments where clinic_id = v_clinic and source = 'online'
        and regexp_replace(coalesce(guest_phone, ''), '\D', '', 'g') = v_digits
        and created_at > now() - interval '1 day') >= 3 then
    raise exception 'limite_atingido';
  end if;
  select id into v_patient from public.patients
   where clinic_id = v_clinic and regexp_replace(coalesce(phone, ''), '\D', '', 'g') = v_digits and not archived limit 1;
  insert into public.appointments (clinic_id, patient_id, professional_id, guest_name, guest_phone, starts_at, ends_at, procedure, source)
    values (v_clinic, v_patient, p_professional, left(trim(p_name), 120), left(p_phone, 30), p_starts_at, v_end,
            left(coalesce(nullif(trim(p_procedure), ''), 'Avaliação'), 120), 'online')
    returning confirm_token into v_id;
  return v_id;
end $$;

create or replace function public.public_appointment(p_token uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'status', a.status, 'starts_at', a.starts_at, 'procedure', a.procedure, 'timezone', c.timezone,
    'patient', split_part(coalesce(p.name, a.guest_name, ''), ' ', 1),
    'professional', m.name, 'clinic', c.name, 'clinic_phone', c.phone, 'address', c.address,
    'logo_url', c.logo_url, 'primary_color', c.primary_color)
  from public.appointments a
  join public.clinics c on c.id = a.clinic_id
  left join public.patients p on p.id = a.patient_id
  left join public.members m on m.id = a.professional_id
  where a.confirm_token = p_token
$$;

create or replace function public.public_confirm(p_token uuid, p_action text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare v_status text;
begin
  select status into v_status from public.appointments where confirm_token = p_token and starts_at > now();
  if v_status is null then return 'nao_encontrado'; end if;
  if v_status not in ('agendado','confirmado') then return v_status; end if;
  if p_action = 'confirmar' then
    update public.appointments set status = 'confirmado', confirmed_at = now() where confirm_token = p_token;
    return 'confirmado';
  elsif p_action = 'cancelar' then
    update public.appointments set status = 'cancelado' where confirm_token = p_token;
    return 'cancelado';
  end if;
  return v_status;
end $$;

create or replace function public.public_checkin(p_slug text, p_phone text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c public.clinics; v_digits text; a record;
begin
  select * into c from public.clinics where slug = p_slug;
  if c.id is null then return jsonb_build_object('ok', false, 'reason', 'clinica'); end if;
  v_digits := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(v_digits) < 8 then return jsonb_build_object('ok', false, 'reason', 'telefone'); end if;
  select ap.id, coalesce(p.name, ap.guest_name) as name, ap.starts_at into a
    from public.appointments ap left join public.patients p on p.id = ap.patient_id
   where ap.clinic_id = c.id
     and (ap.starts_at at time zone c.timezone)::date = (now() at time zone c.timezone)::date
     and ap.status in ('agendado','confirmado')
     and right(regexp_replace(coalesce(p.phone, ap.guest_phone, ''), '\D', '', 'g'), 8) = right(v_digits, 8)
   order by ap.starts_at limit 1;
  if a.id is null then return jsonb_build_object('ok', false, 'reason', 'sem_consulta'); end if;
  update public.appointments set status = 'chegou', checked_in_at = now() where id = a.id;
  return jsonb_build_object('ok', true, 'name', split_part(a.name, ' ', 1),
                            'time', to_char(a.starts_at at time zone c.timezone, 'HH24:MI'));
end $$;

create or replace function public.public_prescription(p_token uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'kind', r.kind, 'items', r.items, 'notes', r.notes, 'created_at', r.created_at,
    'patient', p.name, 'professional', m.name, 'cro', m.cro,
    'clinic', c.name, 'clinic_phone', c.phone, 'address', c.address, 'cnpj', c.cnpj,
    'logo_url', c.logo_url, 'primary_color', c.primary_color)
  from public.prescriptions r
  join public.clinics c on c.id = r.clinic_id
  join public.patients p on p.id = r.patient_id
  left join public.members m on m.id = r.professional_id
  where r.public_token = p_token
$$;

grant execute on function public.public_clinic(text), public.public_slots(text, date, uuid),
  public.public_book(text, timestamptz, uuid, text, text, text), public.public_appointment(uuid),
  public.public_confirm(uuid, text), public.public_checkin(text, text), public.public_prescription(uuid)
  to anon, authenticated;
grant execute on function public.create_clinic(text, text, text, boolean), public.accept_invite() to authenticated;

-- ───────────────────────── Tempo real ─────────────────────────
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.appointments, public.messages;
  end if;
end $$;

-- ───────────────────────── Armazenamento (logos) ─────────────────────────
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public) values ('clinic', 'clinic', true) on conflict (id) do nothing;
    create policy clinic_files_write on storage.objects for insert to authenticated
      with check (bucket_id = 'clinic' and (storage.foldername(name))[1] = public.my_clinic()::text);
    create policy clinic_files_update on storage.objects for update to authenticated
      using (bucket_id = 'clinic' and (storage.foldername(name))[1] = public.my_clinic()::text);
  end if;
end $$;

-- ───────────────────────── Orçamento aprovado → contas a receber ─────────────────────────
-- Qualquer membro pode aprovar; as parcelas são lançadas no financeiro mesmo sem acesso a ele.
create or replace function public.approve_budget(p_budget uuid, p_first_due date, p_method text default null)
returns int language plpgsql volatile security definer set search_path = public as $$
declare b public.budgets; v_total numeric(12,2); v_part numeric(12,2); i int;
begin
  select * into b from public.budgets where id = p_budget and clinic_id = public.my_clinic();
  if b.id is null then raise exception 'orcamento_nao_encontrado'; end if;
  if b.status <> 'aberto' then raise exception 'orcamento_ja_processado'; end if;
  select coalesce(sum(price), 0) - b.discount into v_total from public.budget_items where budget_id = b.id;
  if v_total < 0 then v_total := 0; end if;
  update public.budgets set status = 'aprovado', approved_at = now() where id = b.id;
  v_part := round(v_total / b.installments, 2);
  for i in 1..b.installments loop
    insert into public.transactions (clinic_id, type, category, description, amount, due_date, method, patient_id, budget_id, installment)
    values (b.clinic_id, 'receita', 'Tratamentos', b.title,
            case when i = b.installments then v_total - v_part * (b.installments - 1) else v_part end,
            (p_first_due + make_interval(months => i - 1))::date, p_method, b.patient_id, b.id,
            i || '/' || b.installments);
  end loop;
  return b.installments;
end $$;
grant execute on function public.approve_budget(uuid, date, text) to authenticated;

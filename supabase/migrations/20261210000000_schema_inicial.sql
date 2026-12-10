-- Esquema inicial: perfis, itens da obra, pagamentos e uso da IA.
-- Toda tabela tem Row Level Security: cada pessoa só lê e grava o que é dela.

create type item_status as enum ('nao_fechado', 'fechado', 'pago');
create type metodo_pagamento as enum ('itau', 'nubank', 'outro_cartao', 'pix', 'dinheiro', 'boleto', 'transferencia');
create type modo_pagamento as enum ('avista', 'entrada', 'parcelado', 'parcela');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text,
  apartamento text,
  obra_iniciada boolean,
  onboarding_concluido boolean not null default false,
  aceite_privacidade_em timestamptz,
  criado_em timestamptz not null default now()
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null,
  especificacao text,
  categoria text,
  ambiente text,
  fornecedor text,
  quantidade numeric not null default 1,
  unidade text,
  preco_unitario numeric not null default 0,
  status item_status not null default 'nao_fechado',
  estimado boolean not null default true,
  observacoes text,
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index items_user_idx on public.items (user_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid not null references public.items (id) on delete cascade,
  data date not null default current_date,
  valor numeric not null,
  metodo metodo_pagamento not null,
  modo modo_pagamento not null default 'avista',
  parcelas integer,
  realizado boolean not null default true,
  observacao text,
  criado_em timestamptz not null default now()
);
create index payments_user_idx on public.payments (user_id);
create index payments_item_idx on public.payments (item_id);

-- Registro do uso da IA, para limite diário por pessoa e controle do crédito mensal.
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  modelo text not null,
  tokens_entrada integer not null default 0,
  tokens_saida integer not null default 0,
  criado_em timestamptz not null default now()
);
create index ai_usage_user_dia_idx on public.ai_usage (user_id, criado_em);

alter table public.profiles enable row level security;
alter table public.items enable row level security;
alter table public.payments enable row level security;
alter table public.ai_usage enable row level security;

create policy "perfil próprio" on public.profiles
  for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "itens próprios" on public.items
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "pagamentos próprios" on public.payments
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.items i where i.id = item_id and i.user_id = (select auth.uid()))
  );

-- Uso da IA: a pessoa só lê o próprio; quem grava é o servidor (service role).
create policy "ver o próprio uso" on public.ai_usage
  for select to authenticated using (user_id = (select auth.uid()));

-- Cria o perfil automaticamente no primeiro login.
create function public.cria_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.cria_perfil();

create function public.toca_atualizado_em() returns trigger
language plpgsql set search_path = '' as $$
begin new.atualizado_em = now(); return new; end $$;

create trigger items_atualizado_em before update on public.items
  for each row execute function public.toca_atualizado_em();

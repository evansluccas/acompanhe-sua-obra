-- Entrada por link pessoal + PIN. Estas tabelas só são acessadas pelo servidor (chave secreta):
-- o RLS fica ligado e sem nenhuma política, então ninguém lê nem grava pelo navegador.

create table public.convites (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,          -- sha256 do segredo do link; o link em si não fica guardado
  nome text,
  apartamento text,
  admin boolean not null default false,     -- quem entra por este convite vira administrador
  user_id uuid unique references auth.users (id) on delete set null,
  pin_hash text,                            -- scrypt do PIN; nulo = PIN ainda não criado
  tentativas_erradas integer not null default 0,
  bloqueado_ate timestamptz,
  criado_em timestamptz not null default now(),
  usado_em timestamptz
);

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now()
);

alter table public.convites enable row level security;
alter table public.admins enable row level security;

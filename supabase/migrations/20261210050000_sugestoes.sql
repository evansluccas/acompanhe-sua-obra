-- Piloto: sugestões e problemas relatados pelos moradores. Cada um só grava as suas;
-- só a administração (chave de serviço) lê.
create table public.sugestoes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  texto text not null check (char_length(texto) between 1 and 2000),
  origem text not null default 'app' check (origem in ('app', 'assistente')),
  criado_em timestamptz not null default now()
);
alter table public.sugestoes enable row level security;
create policy "gravar a própria sugestão" on public.sugestoes
  for insert to authenticated with check (user_id = (select auth.uid()));

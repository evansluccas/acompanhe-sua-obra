-- Cadastro aberto: a pessoa se identifica pelo celular (sem SMS) e entra com PIN.
-- O celular só serve de identificador; nada é enviado para ele.
alter table public.convites add column celular text unique;

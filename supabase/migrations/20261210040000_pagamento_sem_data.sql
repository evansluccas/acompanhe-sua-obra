-- Pagamento combinado mas ainda sem data marcada (ex.: parcela "na entrega da obra").
alter table public.payments alter column data drop not null;
alter table public.payments alter column data drop default;

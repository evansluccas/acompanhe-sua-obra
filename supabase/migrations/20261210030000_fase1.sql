-- Fase 1: formas de pagamento genéricas e orçamento por pessoa.
alter type metodo_pagamento add value if not exists 'cartao_credito';
alter type metodo_pagamento add value if not exists 'cartao_debito';
alter table public.profiles add column if not exists orcamento numeric;

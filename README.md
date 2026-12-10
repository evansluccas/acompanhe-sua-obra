# Acompanhe sua obra

Plataforma simples para moradores acompanharem os gastos da reforma: itens, pagamentos (à vista, entrada, parcelas), status e um assistente com IA (Claude) que ajuda a organizar tudo.

## Stack

- Next.js (App Router) + Tailwind
- Supabase: login por código no celular, banco Postgres com Row Level Security (cada pessoa só vê os próprios dados) e armazenamento de documentos
- Claude API (`@anthropic-ai/sdk`), chamada só no servidor
- Hospedagem na Vercel

## Rodar localmente

```bash
cp .env.example .env.local   # preencha as chaves
npm install
npm run dev
```

## Variáveis de ambiente

Veja `.env.example`. Nunca faça commit de `.env.local`.

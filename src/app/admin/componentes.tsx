"use client";

import { useActionState, useState } from "react";
import { criarConvite, novoLink, redefinirPin, type EstadoLink } from "./acoes";

function LinkGerado({ estado }: { estado: EstadoLink }) {
  const [copiado, setCopiado] = useState(false);
  if (estado.erro) return <p className="rounded-xl bg-red-50 p-3 text-red-800">{estado.erro}</p>;
  if (!estado.link) return null;
  const mensagem = `Olá${estado.nome ? `, ${estado.nome}` : ""}! Este é o seu link para o Acompanhe sua obra. No primeiro acesso você cria um PIN de 4 números. Não compartilhe este link: ${estado.link}`;
  return (
    <div className="space-y-2 rounded-xl bg-emerald-50 p-3">
      <p className="text-base">Link pessoal (aparece só agora; envie para a pessoa):</p>
      <p className="break-all rounded-lg bg-white p-2 font-mono text-sm">{estado.link}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(estado.link!);
            setCopiado(true);
          }}
          className="rounded-lg border border-emerald-700 px-3 py-2 text-emerald-800"
        >
          {copiado ? "Copiado!" : "Copiar link"}
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(mensagem)}`}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg bg-emerald-700 px-3 py-2 text-white"
        >
          Enviar pelo WhatsApp
        </a>
      </div>
    </div>
  );
}

export function NovoConvite() {
  const [estado, acao, enviando] = useActionState(criarConvite, {});
  return (
    <form action={acao} className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-xl font-semibold">Convidar morador</h2>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input name="nome" placeholder="Nome" required className="flex-1 rounded-xl border border-stone-300 px-4 py-3" />
        <input name="apartamento" placeholder="Apto (ex.: 116, bloco 1)" className="rounded-xl border border-stone-300 px-4 py-3 sm:w-56" />
      </div>
      <button disabled={enviando} className="rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white disabled:opacity-60">
        {enviando ? "Gerando…" : "Gerar link"}
      </button>
      <LinkGerado estado={estado} />
    </form>
  );
}

export function AcoesConvite({ id }: { id: string }) {
  const [estado, acao, enviando] = useActionState(novoLink.bind(null, id), {});
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2 text-base">
        <form action={acao}>
          <button disabled={enviando} className="rounded-lg border border-stone-300 px-3 py-1">
            Gerar novo link
          </button>
        </form>
        <form
          action={redefinirPin.bind(null, id)}
          onSubmit={(e) => {
            if (!confirm("Apagar o PIN? Depois gere um novo link e mande para a pessoa criar outro PIN. Os dados dela continuam.")) e.preventDefault();
          }}
        >
          <button className="rounded-lg border border-stone-300 px-3 py-1">Redefinir PIN</button>
        </form>
      </div>
      <LinkGerado estado={estado} />
    </div>
  );
}

const MENSAGEM_GRUPO = `Oi, vizinhos! Estou testando um app gratuito para organizar os gastos da reforma do apartamento: o que vai comprar, quanto já pagou, parcelas e uma lista de compras. Tem um assistente que entende mensagem escrita, falada e até foto de orçamento.

Cada um vê só a própria obra; ninguém mais tem acesso aos seus dados.

Para entrar: abra o link, toque em "Primeira vez", coloque seu nome, celular e crie um PIN de 4 números.
https://acompanhe-sua-obra.vercel.app/entrar

Está em teste: se algo não funcionar ou tiver uma ideia, use o botão "Conte para nós" no fim da página.`;

/** Convite para o grupo do condomínio no piloto (cadastro aberto, sem link pessoal). */
export function ConviteGrupo() {
  const [copiado, setCopiado] = useState(false);
  return (
    <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="text-xl font-semibold">Convite para o grupo do condomínio</h2>
      <p className="whitespace-pre-wrap rounded-xl bg-stone-100 p-3 text-base">{MENSAGEM_GRUPO}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(MENSAGEM_GRUPO);
            setCopiado(true);
          }}
          className="rounded-lg border border-emerald-700 px-3 py-2 text-emerald-800"
        >
          {copiado ? "Copiado!" : "Copiar mensagem"}
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(MENSAGEM_GRUPO)}`}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg bg-emerald-700 px-3 py-2 text-white"
        >
          Abrir no WhatsApp
        </a>
      </div>
    </section>
  );
}

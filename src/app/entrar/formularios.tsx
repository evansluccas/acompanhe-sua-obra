"use client";

import { useActionState, useState } from "react";
import { criarConta, entrar, type Estado } from "./acoes";

const campo = "w-full rounded-xl border border-stone-300 bg-white px-4 py-4 text-xl";
const botao =
  "w-full rounded-xl bg-emerald-700 py-4 text-xl font-semibold text-white disabled:opacity-60";

function Campo(props: React.InputHTMLAttributes<HTMLInputElement> & { rotulo: string }) {
  const { rotulo, className, ...resto } = props;
  return (
    <label className="block space-y-2">
      <span className="font-medium">{rotulo}</span>
      <input className={className ?? campo} {...resto} />
    </label>
  );
}

const pin = {
  type: "password",
  inputMode: "numeric" as const,
  pattern: "\\d{4}",
  maxLength: 4,
  autoComplete: "off",
  placeholder: "••••",
  required: true,
  className: `${campo} text-center text-3xl tracking-[0.5em]`,
};

const celular = {
  name: "celular",
  type: "tel",
  inputMode: "tel" as const,
  autoComplete: "tel-national",
  placeholder: "(11) 98765-4321",
  required: true,
};

function Erro({ estado }: { estado: Estado }) {
  return estado.erro ? (
    <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
      {estado.erro}
    </p>
  ) : null;
}

function FormEntrar() {
  const [estado, acao, enviando] = useActionState(entrar, {});
  return (
    <form action={acao} className="space-y-4">
      <Campo rotulo="Celular com DDD" {...celular} />
      <Campo rotulo="PIN" name="pin" {...pin} />
      <button disabled={enviando} className={botao}>
        {enviando ? "Conferindo…" : "Entrar"}
      </button>
      <Erro estado={estado} />
      <p className="text-stone-600">Esqueceu o PIN? Peça ao administrador do app para redefinir.</p>
    </form>
  );
}

function FormCriar() {
  const [estado, acao, enviando] = useActionState(criarConta, {});
  return (
    <form action={acao} className="space-y-4">
      <Campo rotulo="Seu nome" name="nome" autoComplete="name" required />
      <Campo rotulo="Apartamento (opcional)" name="apartamento" placeholder="Ex.: 116, bloco 1" />
      <Campo rotulo="Celular com DDD" {...celular} />
      <p className="-mt-2 text-base text-stone-600">
        O celular serve só para reconhecer você. Não mandamos mensagens.
      </p>
      <Campo rotulo="Crie um PIN de 4 números" name="pin" {...pin} />
      <Campo rotulo="Repita o PIN" name="confirmacao" {...pin} />
      <button disabled={enviando} className={botao}>
        {enviando ? "Criando…" : "Criar meu acesso"}
      </button>
      <Erro estado={estado} />
    </form>
  );
}

export default function Formularios() {
  const [aba, setAba] = useState<"entrar" | "criar">("entrar");
  const estilo = (ativa: boolean) =>
    `flex-1 rounded-xl py-3 text-lg font-semibold ${ativa ? "bg-white shadow-sm" : "text-stone-600"}`;
  return (
    <div className="space-y-6">
      <div className="flex gap-1 rounded-2xl bg-stone-200 p-1">
        <button type="button" onClick={() => setAba("entrar")} className={estilo(aba === "entrar")}>
          Já tenho acesso
        </button>
        <button type="button" onClick={() => setAba("criar")} className={estilo(aba === "criar")}>
          Primeira vez
        </button>
      </div>
      {aba === "entrar" ? <FormEntrar /> : <FormCriar />}
    </div>
  );
}

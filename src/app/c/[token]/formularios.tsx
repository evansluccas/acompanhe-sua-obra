"use client";

import { useActionState } from "react";
import { criarPin, entrarComPin, type Estado } from "./acoes";

const campo = "w-full rounded-xl border border-stone-300 bg-white px-4 py-4 text-xl";
const campoPin = `${campo} text-center text-3xl tracking-[0.5em]`;
const botao =
  "w-full rounded-xl bg-emerald-700 py-4 text-xl font-semibold text-white disabled:opacity-60";

function Erro({ estado }: { estado: Estado }) {
  return estado.erro ? (
    <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
      {estado.erro}
    </p>
  ) : null;
}

function CampoPin({ nome, rotulo }: { nome: string; rotulo: string }) {
  return (
    <label className="block space-y-2">
      <span className="font-medium">{rotulo}</span>
      <input
        name={nome}
        type="password"
        inputMode="numeric"
        pattern="\d{4}"
        maxLength={4}
        autoComplete="off"
        placeholder="••••"
        className={campoPin}
        required
      />
    </label>
  );
}

export function FormCriarPin({
  segredo,
  nome,
  celular,
}: {
  segredo: string;
  nome: string | null;
  celular: string | null;
}) {
  const [estado, acao, enviando] = useActionState(criarPin.bind(null, segredo), {});
  return (
    <form action={acao} className="space-y-4">
      <label className="block space-y-2">
        <span className="font-medium">Seu nome</span>
        <input name="nome" defaultValue={nome ?? ""} className={campo} required />
      </label>
      <label className="block space-y-2">
        <span className="font-medium">Celular com DDD</span>
        <input
          name="celular"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="(11) 98765-4321"
          defaultValue={celular ? celular.slice(2) : ""}
          className={campo}
          required
        />
        <span className="block text-base text-stone-600">
          Com o celular e o PIN você também entra direto pelo site, sem este link.
        </span>
      </label>
      <CampoPin nome="pin" rotulo="Crie um PIN de 4 números" />
      <CampoPin nome="confirmacao" rotulo="Repita o PIN" />
      <p className="text-stone-600">
        Guarde este PIN. Você vai usá-lo para entrar de novo.
      </p>
      <button disabled={enviando} className={botao}>
        {enviando ? "Salvando…" : "Começar"}
      </button>
      <Erro estado={estado} />
    </form>
  );
}

export function FormEntrar({ segredo }: { segredo: string }) {
  const [estado, acao, enviando] = useActionState(entrarComPin.bind(null, segredo), {});
  return (
    <form action={acao} className="space-y-4">
      <CampoPin nome="pin" rotulo="Digite seu PIN" />
      <button disabled={enviando} className={botao}>
        {enviando ? "Conferindo…" : "Entrar"}
      </button>
      <Erro estado={estado} />
      <p className="text-stone-600">Esqueceu o PIN? Peça ao administrador para redefinir.</p>
    </form>
  );
}

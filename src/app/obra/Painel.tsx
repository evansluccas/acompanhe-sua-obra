"use client";

import { useState } from "react";
import {
  ORDEM_STATUS,
  STATUS,
  brl,
  brlCurto,
  dataBR,
  faltaDo,
  hojeISO,
  lerNumero,
  pagoDo,
  rotuloMetodo,
  totalDo,
  nItens,
} from "@/lib/obra";
import type { Obra } from "./useObra";

function Cartao({ rotulo, valor, detalhe, destaque }: { rotulo: string; valor: string; detalhe?: string; destaque?: boolean }) {
  return (
    <div className={`rounded-2xl p-5 shadow-sm ${destaque ? "bg-emerald-800 text-white" : "bg-white"}`}>
      <p className={destaque ? "text-emerald-100" : "text-stone-600"}>{rotulo}</p>
      <p className="text-3xl font-semibold tabular-nums">{valor}</p>
      {detalhe && <p className={`text-base ${destaque ? "text-emerald-100" : "text-stone-500"}`}>{detalhe}</p>}
    </div>
  );
}

function Barras({ titulo, linhas }: { titulo: string; linhas: { rotulo: string; pago: number; falta: number }[] }) {
  const max = Math.max(1, ...linhas.map((l) => l.pago + l.falta));
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm">
      <h3 className="mb-3 text-lg font-semibold">{titulo}</h3>
      {linhas.length === 0 ? (
        <p className="text-stone-500">Nada ainda.</p>
      ) : (
        <ul className="space-y-3">
          {linhas.map((l) => (
            <li key={l.rotulo} className="space-y-1">
              <div className="flex justify-between gap-2 text-base">
                <span className="truncate">{l.rotulo}</span>
                <span className="font-semibold tabular-nums">{brlCurto(l.pago + l.falta)}</span>
              </div>
              <div className="flex h-3 overflow-hidden rounded-full bg-stone-100">
                <span className="bg-emerald-600" style={{ width: `${(l.pago / max) * 100}%` }} />
                <span className="bg-amber-400" style={{ width: `${(l.falta / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Painel({ obra, abrir }: { obra: Obra; abrir: (id: string) => void }) {
  const { itens, pagamentos, pagamentosDo, orcamento, salvarOrcamento } = obra;
  const [editandoOrc, setEditandoOrc] = useState(false);

  const total = itens.reduce((s, i) => s + totalDo(i), 0);
  const pago = itens.reduce((s, i) => s + pagoDo(i, pagamentosDo(i.id)), 0);
  const falta = Math.max(0, total - pago);
  const fechadoFalta = itens
    .filter((i) => i.status === "fechado")
    .reduce((s, i) => s + faltaDo(i, pagamentosDo(i.id)), 0);

  const agrupar = (chave: (i: (typeof itens)[number]) => string) => {
    const m = new Map<string, { pago: number; falta: number }>();
    for (const i of itens) {
      const k = chave(i);
      const a = m.get(k) ?? { pago: 0, falta: 0 };
      const ps = pagamentosDo(i.id);
      a.pago += pagoDo(i, ps);
      a.falta += faltaDo(i, ps);
      m.set(k, a);
    }
    return [...m.entries()]
      .map(([rotulo, v]) => ({ rotulo, ...v }))
      .sort((a, b) => b.pago + b.falta - (a.pago + a.falta))
      .slice(0, 8);
  };

  const hoje = hojeISO();
  const proximos = pagamentos
    .filter((p) => !p.realizado)
    .sort((a, b) => a.data.localeCompare(b.data))
    .slice(0, 6);
  const nomeDo = (id: string) => itens.find((i) => i.id === id)?.nome ?? "";

  if (itens.length === 0) {
    return (
      <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
        <p className="text-xl font-semibold">Sua obra ainda está vazia</p>
        <p className="mt-2 text-stone-600">
          Comece pela aba <b>Itens</b> e cadastre o que vai comprar ou contratar: mão de obra, piso,
          marcenaria… Depois registre cada pagamento.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao destaque rotulo="Custo previsto da obra" valor={brl(total)} detalhe={nItens(itens.length)} />
        <Cartao rotulo="Já pago" valor={brl(pago)} detalhe={total ? `${Math.round((pago / total) * 100)}% do total` : undefined} />
        <Cartao rotulo="Falta pagar" valor={brl(falta)} detalhe={`${brl(fechadoFalta)} já contratados`} />
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <p className="text-stone-600">Orçamento</p>
          {editandoOrc ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const v = lerNumero(String(new FormData(e.currentTarget).get("orc") ?? ""));
                salvarOrcamento(v > 0 ? v : null);
                setEditandoOrc(false);
              }}
              className="mt-1 flex gap-2"
            >
              <input name="orc" autoFocus inputMode="decimal" defaultValue={orcamento ?? ""} placeholder="Ex.: 300.000" className="w-full rounded-lg border border-stone-300 px-3 py-2" />
              <button className="rounded-lg bg-emerald-700 px-3 text-white">OK</button>
            </form>
          ) : orcamento ? (
            <button onClick={() => setEditandoOrc(true)} className="text-left">
              <p className="text-3xl font-semibold tabular-nums">{brl(orcamento)}</p>
              <p className={`text-base ${total > orcamento ? "text-red-700" : "text-stone-500"}`}>
                {total > orcamento ? `${brl(total - orcamento)} acima` : `${brl(orcamento - total)} de folga`}
              </p>
            </button>
          ) : (
            <button onClick={() => setEditandoOrc(true)} className="mt-2 text-emerald-800 underline">
              Definir quanto pretende gastar
            </button>
          )}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {ORDEM_STATUS.map((s) => {
          const doStatus = itens.filter((i) => i.status === s);
          const soma = doStatus.reduce((acc, i) => acc + totalDo(i), 0);
          return (
            <div key={s} className="rounded-2xl bg-white p-5 shadow-sm">
              <span className={`rounded-full px-3 py-1 text-base font-semibold ${STATUS[s].fundo} ${STATUS[s].cor}`}>
                {STATUS[s].rotulo}
              </span>
              <p className="mt-3 text-2xl font-semibold tabular-nums">{brl(soma)}</p>
              <p className="text-base text-stone-500">{nItens(doStatus.length)}</p>
            </div>
          );
        })}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Barras titulo="Por categoria" linhas={agrupar((i) => i.categoria || "Sem categoria")} />
        <Barras titulo="Por ambiente" linhas={agrupar((i) => i.ambiente || "Geral")} />
      </section>
      <p className="-mt-3 flex gap-4 text-base text-stone-600">
        <span><i className="mr-1 inline-block h-3 w-3 rounded-sm bg-emerald-600" />Pago</span>
        <span><i className="mr-1 inline-block h-3 w-3 rounded-sm bg-amber-400" />Falta pagar</span>
      </p>

      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-lg font-semibold">Próximos pagamentos</h3>
        {proximos.length === 0 ? (
          <p className="text-stone-500">Nenhum pagamento agendado.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {proximos.map((p) => (
              <li key={p.id}>
                <button onClick={() => abrir(p.item_id)} className="flex w-full justify-between gap-3 py-3 text-left">
                  <span>
                    <span className="font-medium">{nomeDo(p.item_id)}</span>
                    <span className="block text-base text-stone-500">
                      {dataBR(p.data)}
                      {p.data < hoje && <b className="text-red-700"> · atrasado</b>} · {rotuloMetodo(p.metodo)}
                      {p.observacao ? ` · ${p.observacao}` : ""}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{brl(p.valor)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

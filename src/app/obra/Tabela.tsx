"use client";

import { useState } from "react";
import { ORDEM_STATUS, STATUS, brl, faltaDo, pagoDo, qtd, totalDo, type Status, nItens } from "@/lib/obra";
import Filtros, { aplicar, filtroVazio, type Filtro } from "./Filtros";
import type { Obra } from "./useObra";

export function SeletorStatus({ valor, mudar }: { valor: Status; mudar: (s: Status) => void }) {
  return (
    <select
      value={valor}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => mudar(e.target.value as Status)}
      className={`rounded-full px-3 py-1 text-base font-semibold ${STATUS[valor].fundo} ${STATUS[valor].cor}`}
      aria-label="Status"
    >
      {ORDEM_STATUS.map((s) => (
        <option key={s} value={s}>{STATUS[s].rotulo}</option>
      ))}
    </select>
  );
}

export default function Tabela({ obra, abrir }: { obra: Obra; abrir: (id: string) => void }) {
  const { itens, pagamentosDo, atualizarItem } = obra;
  const [filtro, setFiltro] = useState<Filtro>(filtroVazio);
  const visiveis = aplicar(itens, filtro);

  // Agrupa por ambiente, como na planilha original.
  const grupos = new Map<string, typeof visiveis>();
  for (const i of visiveis) {
    const k = i.ambiente || "Geral";
    grupos.set(k, [...(grupos.get(k) ?? []), i]);
  }
  const soma = (xs: typeof visiveis, f: (i: (typeof xs)[number]) => number) => xs.reduce((s, i) => s + f(i), 0);
  const total = soma(visiveis, totalDo);
  const pago = soma(visiveis, (i) => pagoDo(i, pagamentosDo(i.id)));

  return (
    <div className="space-y-4">
      <Filtros itens={itens} filtro={filtro} mudar={setFiltro} />
      <p className="flex flex-wrap gap-x-6 text-base text-stone-600">
        <span>{nItens(visiveis.length)}</span>
        <span>Total <b className="text-stone-900">{brl(total)}</b></span>
        <span>Pago <b className="text-stone-900">{brl(pago)}</b></span>
        <span>Falta <b className="text-stone-900">{brl(Math.max(0, total - pago))}</b></span>
      </p>

      {visiveis.length === 0 && (
        <p className="rounded-2xl bg-white p-6 text-center text-stone-600 shadow-sm">
          {itens.length === 0 ? "Nenhum item ainda. Toque em “+ Novo item” para começar." : "Nenhum item com esses filtros."}
        </p>
      )}

      {/* Celular: lista de cartões */}
      <div className="space-y-5 md:hidden">
        {[...grupos.entries()].map(([amb, xs]) => (
          <section key={amb} className="space-y-2">
            <h3 className="flex justify-between font-semibold text-stone-700">
              <span>{amb}</span>
              <span className="tabular-nums">{brl(soma(xs, totalDo))}</span>
            </h3>
            {xs.map((i) => {
              const ps = pagamentosDo(i.id);
              return (
                <div key={i.id} onClick={() => abrir(i.id)} className="cursor-pointer space-y-2 rounded-2xl bg-white p-4 shadow-sm">
                  <div className="flex justify-between gap-3">
                    <p className="font-semibold">{i.nome}</p>
                    <p className="font-semibold tabular-nums">{brl(totalDo(i))}</p>
                  </div>
                  <p className="text-base text-stone-500">
                    {[i.categoria, `${qtd(i.quantidade)} ${i.unidade ?? ""} × ${brl(i.preco_unitario)}`].filter(Boolean).join(" · ")}
                    {i.estimado && " · estimado"}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <SeletorStatus valor={i.status} mudar={(s) => atualizarItem(i.id, { status: s }, true)} />
                    {faltaDo(i, ps) > 0 && pagoDo(i, ps) > 0 && (
                      <span className="text-base text-stone-600">falta {brl(faltaDo(i, ps))}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        ))}
      </div>

      {/* Computador: tabela */}
      {visiveis.length > 0 && (
        <div className="hidden overflow-x-auto rounded-2xl bg-white shadow-sm md:block">
          <table className="w-full text-base">
            <thead className="bg-stone-100 text-left text-sm uppercase tracking-wide text-stone-600">
              <tr>
                <th className="px-3 py-3">Item</th>
                <th className="px-3 py-3">Categoria</th>
                <th className="px-3 py-3 text-right">Qtd.</th>
                <th className="px-3 py-3 text-right">Preço unit.</th>
                <th className="px-3 py-3 text-right">Total</th>
                <th className="px-3 py-3 text-right">Pago</th>
                <th className="px-3 py-3">Status</th>
              </tr>
            </thead>
            {[...grupos.entries()].map(([amb, xs]) => (
              <tbody key={amb}>
                <tr className="bg-stone-50 font-semibold">
                  <td className="px-3 py-2" colSpan={4}>{amb}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{brl(soma(xs, totalDo))}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{brl(soma(xs, (i) => pagoDo(i, pagamentosDo(i.id))))}</td>
                  <td />
                </tr>
                {xs.map((i) => (
                  <tr key={i.id} onClick={() => abrir(i.id)} className="cursor-pointer border-t border-stone-100 hover:bg-emerald-50/50">
                    <td className="px-3 py-2">
                      <span className="font-medium">{i.nome}</span>
                      {i.estimado && <span className="ml-2 rounded border border-dashed border-stone-300 px-1 text-sm text-stone-500">estimado</span>}
                      {i.especificacao && <span className="block truncate text-sm text-stone-500">{i.especificacao}</span>}
                    </td>
                    <td className="px-3 py-2 text-stone-600">{i.categoria}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{qtd(i.quantidade)} {i.unidade}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{brl(i.preco_unitario)}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{brl(totalDo(i))}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{brl(pagoDo(i, pagamentosDo(i.id)))}</td>
                    <td className="px-3 py-2">
                      <SeletorStatus valor={i.status} mudar={(s) => atualizarItem(i.id, { status: s }, true)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </div>
  );
}

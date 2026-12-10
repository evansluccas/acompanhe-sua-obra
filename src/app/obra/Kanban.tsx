"use client";

import { useState } from "react";
import { ORDEM_STATUS, STATUS, brl, pagoDo, totalDo, type Status, nItens } from "@/lib/obra";
import Filtros, { aplicar, filtroVazio, type Filtro } from "./Filtros";
import type { Obra } from "./useObra";

export default function Kanban({ obra, abrir }: { obra: Obra; abrir: (id: string) => void }) {
  const { itens, pagamentosDo, atualizarItem } = obra;
  const [filtro, setFiltro] = useState<Filtro>(filtroVazio);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<Status | null>(null);
  const visiveis = aplicar(itens, filtro, false);

  return (
    <div className="space-y-4">
      <Filtros itens={itens} filtro={filtro} mudar={setFiltro} comStatus={false} />
      <p className="text-base text-stone-600">
        No computador, arraste o cartão para outra coluna. No celular, troque o status no próprio cartão.
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        {ORDEM_STATUS.map((s) => {
          const xs = visiveis.filter((i) => i.status === s);
          return (
            <section
              key={s}
              onDragOver={(e) => {
                e.preventDefault();
                setSobre(s);
              }}
              onDragLeave={() => setSobre(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (arrastando) atualizarItem(arrastando, { status: s }, true);
                setArrastando(null);
                setSobre(null);
              }}
              className={`min-h-48 space-y-3 rounded-2xl border-2 bg-stone-100 p-3 ${sobre === s ? "border-emerald-600" : "border-transparent"}`}
            >
              <header className="px-1">
                <span className={`rounded-full px-3 py-1 text-base font-semibold ${STATUS[s].fundo} ${STATUS[s].cor}`}>
                  {STATUS[s].rotulo}
                </span>
                <p className="mt-2 text-2xl font-semibold tabular-nums">{brl(xs.reduce((a, i) => a + totalDo(i), 0))}</p>
                <p className="text-base text-stone-500">{nItens(xs.length)}</p>
              </header>
              {xs.map((i) => {
                const pago = pagoDo(i, pagamentosDo(i.id));
                return (
                  <div
                    key={i.id}
                    draggable
                    onDragStart={() => setArrastando(i.id)}
                    onDragEnd={() => setArrastando(null)}
                    onClick={() => abrir(i.id)}
                    className={`cursor-grab space-y-2 rounded-xl bg-white p-3 shadow-sm ${arrastando === i.id ? "opacity-50" : ""}`}
                  >
                    <p className="font-semibold leading-snug">{i.nome}</p>
                    <p className="text-base text-stone-500">{[i.ambiente, i.categoria].filter(Boolean).join(" · ")}</p>
                    <div className="flex items-center justify-between text-base">
                      <span className="font-semibold tabular-nums">{brl(totalDo(i))}</span>
                      {pago > 0 && s !== "pago" && <span className="text-stone-500">pago {brl(pago)}</span>}
                    </div>
                    <select
                      value={i.status}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => atualizarItem(i.id, { status: e.target.value as Status }, true)}
                      className="w-full rounded-lg border border-stone-200 px-2 py-1 text-base md:hidden"
                      aria-label="Mover para"
                    >
                      {ORDEM_STATUS.map((x) => (
                        <option key={x} value={x}>Mover: {STATUS[x].rotulo}</option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}

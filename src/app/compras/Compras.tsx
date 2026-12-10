"use client";

import { useMemo, useState } from "react";
import { brl, qtd, totalDo, type Item } from "@/lib/obra";
import ItemDetalhe from "../obra/ItemDetalhe";
import { useObra } from "../obra/useObra";

// Serviços e contratos não são "comprados na loja": ficam fora da seleção inicial.
const SERVICOS = ["Mão de obra", "Serviços e outros", "Marcenaria", "Gesso e forro"];
const fornecedorDo = (i: Item) => i.fornecedor?.trim() || "Loja ainda não definida";

/** Lista do que falta comprar, por loja, para levar à loja ou mandar no WhatsApp. */
export default function Compras() {
  const obra = useObra();
  const pendentes = useMemo(() => obra.itens.filter((i) => i.status !== "pago"), [obra.itens]);
  const [marcados, setMarcados] = useState<Set<string> | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const escolhidos =
    marcados ?? new Set(pendentes.filter((i) => !SERVICOS.includes(i.categoria ?? "") && i.unidade !== "vb").map((i) => i.id));

  const alternar = (id: string) => {
    const novo = new Set(escolhidos);
    if (novo.has(id)) novo.delete(id);
    else novo.add(id);
    setMarcados(novo);
  };

  const grupos = new Map<string, Item[]>();
  for (const i of pendentes) grupos.set(fornecedorDo(i), [...(grupos.get(fornecedorDo(i)) ?? []), i]);
  const lista = pendentes.filter((i) => escolhidos.has(i.id));
  const total = lista.reduce((s, i) => s + totalDo(i), 0);

  function textoDaLista() {
    const porLoja = new Map<string, Item[]>();
    for (const i of lista) porLoja.set(fornecedorDo(i), [...(porLoja.get(fornecedorDo(i)) ?? []), i]);
    const partes = ["Lista de compras da obra", ""];
    for (const [loja, xs] of porLoja) {
      partes.push(`*${loja}*`);
      for (const i of xs) {
        partes.push(`- ${i.nome}${i.especificacao ? ` (${i.especificacao})` : ""}: ${qtd(i.quantidade)} ${i.unidade ?? ""}`.trimEnd());
      }
      partes.push("");
    }
    partes.push(`Total estimado: ${brl(total)}`);
    return partes.join("\n");
  }

  if (obra.carregando) return <p className="text-stone-600">Carregando…</p>;

  return (
    <div className="space-y-5">
      <div className="print:hidden">
        <h1 className="text-2xl font-semibold">Lista de compras</h1>
        <p className="text-stone-600">
          Tudo o que ainda não está pago. Marque o que quer na lista e mande no WhatsApp ou imprima. Depois de
          comprar, toque no item para registrar o pagamento.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 shadow-sm print:hidden">
        <p className="flex-1">
          <b>{lista.length}</b> na lista · total estimado <b>{brl(total)}</b>
        </p>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(textoDaLista())}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={lista.length === 0}
          className={`rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white ${lista.length === 0 ? "pointer-events-none opacity-50" : ""}`}
        >
          Mandar no WhatsApp
        </a>
        <button onClick={() => window.print()} disabled={lista.length === 0} className="rounded-xl border border-stone-300 px-5 py-3 font-semibold disabled:opacity-50">
          Imprimir
        </button>
      </div>

      {pendentes.length === 0 && <p className="rounded-2xl bg-white p-6 text-center shadow-sm">Nada pendente: tudo está pago. 🎉</p>}

      {[...grupos].map(([loja, xs]) => (
        <section key={loja} className="space-y-2 print:break-inside-avoid">
          <h2 className="text-xl font-semibold">{loja}</h2>
          <ul className="divide-y divide-stone-200 rounded-2xl bg-white shadow-sm print:shadow-none">
            {xs.map((i) => (
              <li key={i.id} className={`flex items-center gap-3 p-3 ${escolhidos.has(i.id) ? "" : "print:hidden"}`}>
                <input
                  type="checkbox"
                  checked={escolhidos.has(i.id)}
                  onChange={() => alternar(i.id)}
                  aria-label={`Incluir ${i.nome} na lista`}
                  className="h-6 w-6 shrink-0"
                />
                <button onClick={() => setAberto(i.id)} className="min-w-0 flex-1 text-left">
                  <span className="block font-medium">{i.nome}</span>
                  <span className="block text-base text-stone-600">
                    {qtd(i.quantidade)} {i.unidade} {i.especificacao ? `· ${i.especificacao}` : ""}
                  </span>
                </button>
                <span className="shrink-0 text-right">
                  {brl(totalDo(i))}
                  {i.estimado && <span className="block text-sm text-stone-500">estimado</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {aberto && <ItemDetalhe obra={obra} id={aberto} fechar={() => setAberto(null)} />}
    </div>
  );
}

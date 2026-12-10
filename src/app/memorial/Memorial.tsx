"use client";

import { useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { STATUS, brl, dataBR, hojeISO, qtd, totalDo, type Item } from "@/lib/obra";
import { useObra } from "../obra/useObra";

/** Memorial descritivo: o que vai em cada ambiente, com especificação, para arquiteto, engenheiro ou condomínio. */
export default function Memorial() {
  const obra = useObra();
  const [comValores, setComValores] = useState(false);
  const [semNaoFechados, setSemNaoFechados] = useState(false);
  const [perfil, setPerfil] = useState<{ nome: string | null; apartamento: string | null } | null>(null);

  useEffect(() => {
    criarClienteNavegador()
      .from("profiles")
      .select("nome, apartamento")
      .maybeSingle()
      .then(({ data }) => setPerfil(data));
  }, []);

  const ambientes = useMemo(() => {
    const xs = obra.itens.filter((i) => !semNaoFechados || i.status !== "nao_fechado");
    const m = new Map<string, Map<string, Item[]>>();
    for (const i of xs) {
      const amb = i.ambiente || "Geral";
      const cat = i.categoria || "Outros";
      if (!m.has(amb)) m.set(amb, new Map());
      const c = m.get(amb)!;
      c.set(cat, [...(c.get(cat) ?? []), i]);
    }
    // "Geral" por último: o que vale para a casa toda fecha o documento.
    return [...m].sort(([a], [b]) => (a === "Geral" ? 1 : b === "Geral" ? -1 : a.localeCompare(b, "pt-BR")));
  }, [obra.itens, semNaoFechados]);

  if (obra.carregando) return <p className="text-stone-600">Carregando…</p>;

  const totalGeral = ambientes.reduce((s, [, cats]) => s + [...cats.values()].flat().reduce((t, i) => t + totalDo(i), 0), 0);

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm print:hidden">
        <p className="text-stone-600">
          Documento com tudo o que vai em cada ambiente. Serve para mostrar ao arquiteto, ao engenheiro ou à
          administração do condomínio. Para guardar em PDF, toque em Imprimir e escolha &quot;Salvar como PDF&quot;.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={comValores} onChange={(e) => setComValores(e.target.checked)} className="h-5 w-5" />
            Mostrar valores
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={semNaoFechados} onChange={(e) => setSemNaoFechados(e.target.checked)} className="h-5 w-5" />
            Só o que já está fechado ou pago
          </label>
          <button onClick={() => window.print()} className="ml-auto rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white">
            Imprimir
          </button>
        </div>
      </div>

      <header className="space-y-1">
        <h1 className="text-3xl font-semibold">Memorial descritivo da reforma</h1>
        <p className="text-stone-600">
          {[perfil?.nome, perfil?.apartamento && `Apartamento ${perfil.apartamento}`].filter(Boolean).join(" · ")}
          {perfil?.nome || perfil?.apartamento ? " · " : ""}Atualizado em {dataBR(hojeISO())}
        </p>
      </header>

      {ambientes.length === 0 && <p>Nenhum item cadastrado ainda.</p>}

      {ambientes.map(([amb, cats]) => (
        <section key={amb} className="space-y-3 print:break-inside-avoid-page">
          <h2 className="border-b-2 border-stone-800 pb-1 text-2xl font-semibold">{amb}</h2>
          {[...cats].map(([cat, xs]) => (
            <div key={cat} className="space-y-1">
              <h3 className="font-semibold text-stone-700">{cat}</h3>
              <ul className="space-y-2">
                {xs.map((i) => (
                  <li key={i.id} className="print:break-inside-avoid">
                    <span className="font-medium">{i.nome}</span>
                    <span className="text-stone-600">
                      {" "}· {qtd(i.quantidade)} {i.unidade}
                      {i.fornecedor ? ` · ${i.fornecedor}` : ""}
                      {" "}· {STATUS[i.status].rotulo}
                      {comValores ? ` · ${brl(totalDo(i))}${i.estimado ? " (estimado)" : ""}` : ""}
                    </span>
                    {i.especificacao && <span className="block text-base text-stone-700">{i.especificacao}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}

      {comValores && ambientes.length > 0 && (
        <p className="border-t-2 border-stone-800 pt-2 text-xl font-semibold">Total: {brl(totalGeral)}</p>
      )}
    </div>
  );
}

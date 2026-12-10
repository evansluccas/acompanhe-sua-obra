"use client";

import { useState } from "react";
import {
  AMBIENTES,
  CATEGORIAS,
  METODOS,
  UNIDADES,
  agendadoDo,
  brl,
  dataBR,
  faltaDo,
  hojeISO,
  lerNumero,
  pagoDo,
  r2,
  rotuloMetodo,
  somarMeses,
  totalDo,
  type Item,
  type Metodo,
  type Pagamento,
} from "@/lib/obra";
import { SeletorStatus } from "./Tabela";
import type { Obra } from "./useObra";

const campo = "w-full rounded-xl border border-stone-300 bg-white px-3 py-2";
const rotulo = "block space-y-1 text-base font-medium text-stone-700";
const moeda = (v: number) => (v ? v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");

type Tipo = "avista" | "entrada" | "parcelado";

function NovoPagamento({ item, falta, obra, fechar }: { item: Item; falta: number; obra: Obra; fechar: () => void }) {
  const [tipo, setTipo] = useState<Tipo>("avista");
  const [valor, setValor] = useState(moeda(falta));
  const [data, setData] = useState(hojeISO());
  const [metodo, setMetodo] = useState<Metodo>("pix");
  const [parcelas, setParcelas] = useState("2");
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const v = lerNumero(valor);
  const n = Math.max(2, Math.min(48, parseInt(parcelas) || 2));
  const hoje = hojeISO();

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (v <= 0) return setAviso("Digite o valor do pagamento.");
    setSalvando(true);
    let novos: Omit<Pagamento, "id">[];
    if (tipo === "parcelado") {
      const parcela = r2(v / n);
      novos = Array.from({ length: n }, (_, k) => {
        const d = somarMeses(data, k);
        return {
          item_id: item.id,
          data: d,
          valor: k === n - 1 ? r2(v - parcela * (n - 1)) : parcela,
          metodo,
          modo: "parcela" as const,
          parcelas: n,
          realizado: d <= hoje,
          observacao: `Parcela ${k + 1}/${n}`,
        };
      });
    } else {
      novos = [{ item_id: item.id, data, valor: v, metodo, modo: tipo, parcelas: null, realizado: data <= hoje, observacao: null }];
    }
    const ok = await obra.adicionarPagamentos(novos);
    setSalvando(false);
    if (!ok) return;

    // Ajusta o status: quem paga algo já fechou; quem quitou tudo está pago.
    const pagos = [...obra.pagamentosDo(item.id), ...novos.map((p) => ({ ...p, id: "" }))];
    const quitado = totalDo(item) > 0 && pagos.filter((p) => p.realizado).reduce((s, p) => s + p.valor, 0) >= totalDo(item) - 0.01;
    if (quitado && item.status !== "pago") obra.atualizarItem(item.id, { status: "pago" }, true);
    else if (!quitado && item.status === "nao_fechado") obra.atualizarItem(item.id, { status: "fechado" }, true);
    fechar();
  }

  const botaoTipo = (t: Tipo, txt: string) => (
    <button
      type="button"
      aria-pressed={tipo === t}
      onClick={() => setTipo(t)}
      className={`flex-1 rounded-lg px-3 py-2 font-semibold ${tipo === t ? "bg-emerald-700 text-white" : "text-stone-600"}`}
    >
      {txt}
    </button>
  );

  return (
    <form onSubmit={salvar} className="space-y-3 rounded-2xl bg-stone-100 p-4">
      <p className="font-semibold">Registrar pagamento</p>
      <div className="flex gap-1 rounded-xl border border-stone-300 bg-white p-1">
        {botaoTipo("avista", "À vista")}
        {botaoTipo("entrada", "Entrada")}
        {botaoTipo("parcelado", "Parcelado")}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className={rotulo}>
          <span>{tipo === "parcelado" ? "Valor total" : "Valor"}</span>
          <input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" placeholder="0,00" className={campo} />
        </label>
        <label className={rotulo}>
          <span>{tipo === "parcelado" ? "1ª parcela em" : "Data"}</span>
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} className={campo} required />
        </label>
        <label className={rotulo}>
          <span>Forma</span>
          <select value={metodo} onChange={(e) => setMetodo(e.target.value as Metodo)} className={campo}>
            {METODOS.map((m) => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}
          </select>
        </label>
        {tipo === "parcelado" && (
          <label className={rotulo}>
            <span>Nº de parcelas</span>
            <input value={parcelas} onChange={(e) => setParcelas(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className={campo} />
          </label>
        )}
      </div>
      {tipo === "parcelado" && v > 0 && (
        <p className="text-base text-stone-600">
          {n}× de {brl(r2(v / n))}, uma por mês. As parcelas com data futura ficam como “a pagar”.
        </p>
      )}
      {aviso && <p className="text-red-700">{aviso}</p>}
      <div className="flex gap-2">
        <button disabled={salvando} className="flex-1 rounded-xl bg-emerald-700 py-3 font-semibold text-white disabled:opacity-60">
          {salvando ? "Salvando…" : "Salvar pagamento"}
        </button>
        <button type="button" onClick={fechar} className="rounded-xl border border-stone-300 px-4">
          Cancelar
        </button>
      </div>
    </form>
  );
}

export default function ItemDetalhe({ obra, id, fechar }: { obra: Obra; id: string; fechar: () => void }) {
  const item = obra.itens.find((i) => i.id === id);
  const [pagando, setPagando] = useState(false);
  const [confirmarApagar, setConfirmarApagar] = useState(false);
  if (!item) return null;

  const pags = obra.pagamentosDo(item.id).sort((a, b) => a.data.localeCompare(b.data));
  const muda = (m: Partial<Item>) => obra.atualizarItem(item.id, m);
  const total = totalDo(item);
  const pago = pagoDo(item, pags);
  const falta = faltaDo(item, pags);
  const hoje = hojeISO();

  return (
    <>
      <div className="fixed inset-0 z-20 bg-black/40" onClick={fechar} />
      <aside className="fixed inset-y-0 right-0 z-30 flex w-full max-w-xl flex-col bg-white shadow-2xl">
        <header className="flex items-center gap-3 border-b border-stone-200 p-4">
          <h2 className="min-w-0 flex-1 truncate text-xl font-semibold">{item.nome || "Item"}</h2>
          <button onClick={fechar} className="rounded-xl border border-stone-300 px-4 py-2">Fechar</button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto p-4 pb-10">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[["Total", total], ["Pago", pago], ["Falta", falta]].map(([r, v]) => (
              <div key={r} className="rounded-xl bg-stone-100 p-3">
                <p className="text-sm uppercase text-stone-500">{r}</p>
                <p className="text-lg font-semibold tabular-nums">{brl(v as number)}</p>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-base text-stone-600">Status:</span>
            <SeletorStatus valor={item.status} mudar={(s) => obra.atualizarItem(item.id, { status: s }, true)} />
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Pagamentos</h3>
              {agendadoDo(pags) > 0 && <span className="text-base text-stone-500">{brl(agendadoDo(pags))} agendados</span>}
            </div>
            {pags.length === 0 && !pagando && <p className="text-stone-500">Nenhum pagamento registrado.</p>}
            {pags.length > 0 && (
              <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200">
                {pags.map((p) => (
                  <li key={p.id} className={`flex items-center gap-3 p-3 ${p.realizado ? "" : "bg-amber-50"}`}>
                    <input
                      type="checkbox"
                      checked={p.realizado}
                      onChange={(e) => obra.atualizarPagamento(p.id, { realizado: e.target.checked })}
                      className="h-5 w-5 accent-emerald-700"
                      aria-label="Já foi pago"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold tabular-nums">{brl(p.valor)}</p>
                      <p className="text-base text-stone-500">
                        {dataBR(p.data)} · {rotuloMetodo(p.metodo)}
                        {p.modo === "entrada" && " · entrada"}
                        {p.observacao && ` · ${p.observacao}`}
                        {!p.realizado && (p.data < hoje ? " · atrasado" : " · a pagar")}
                      </p>
                    </div>
                    <button
                      onClick={() => confirm("Apagar este pagamento?") && obra.apagarPagamento(p.id)}
                      className="px-2 text-stone-400 hover:text-red-700"
                      aria-label="Apagar pagamento"
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {pagando ? (
              <NovoPagamento item={item} falta={falta} obra={obra} fechar={() => setPagando(false)} />
            ) : (
              <button onClick={() => setPagando(true)} className="w-full rounded-xl bg-emerald-700 py-3 text-lg font-semibold text-white">
                + Registrar pagamento
              </button>
            )}
          </section>

          <section className="grid grid-cols-2 gap-3" key={item.id}>
            <h3 className="col-span-2 text-lg font-semibold">Dados do item</h3>
            <label className={`${rotulo} col-span-2`}>
              <span>Nome</span>
              <input defaultValue={item.nome} onChange={(e) => muda({ nome: e.target.value })} className={campo} />
            </label>
            <label className={`${rotulo} col-span-2`}>
              <span>Descrição / especificação</span>
              <input defaultValue={item.especificacao ?? ""} onChange={(e) => muda({ especificacao: e.target.value || null })} className={campo} />
            </label>
            <label className={rotulo}>
              <span>Categoria</span>
              <input list="lista-categorias" defaultValue={item.categoria ?? ""} onChange={(e) => muda({ categoria: e.target.value || null })} className={campo} />
            </label>
            <label className={rotulo}>
              <span>Ambiente</span>
              <input list="lista-ambientes" defaultValue={item.ambiente ?? ""} onChange={(e) => muda({ ambiente: e.target.value || null })} className={campo} />
            </label>
            <label className={rotulo}>
              <span>Quantidade</span>
              <input inputMode="decimal" defaultValue={String(item.quantidade).replace(".", ",")} onChange={(e) => muda({ quantidade: lerNumero(e.target.value) })} className={campo} />
            </label>
            <label className={rotulo}>
              <span>Unidade</span>
              <input list="lista-unidades" defaultValue={item.unidade ?? ""} onChange={(e) => muda({ unidade: e.target.value || null })} className={campo} />
            </label>
            <label className={rotulo}>
              <span>Preço unitário (R$)</span>
              <input inputMode="decimal" defaultValue={moeda(item.preco_unitario)} onChange={(e) => muda({ preco_unitario: lerNumero(e.target.value) })} className={campo} />
            </label>
            <label className={rotulo}>
              <span>Fornecedor</span>
              <input defaultValue={item.fornecedor ?? ""} onChange={(e) => muda({ fornecedor: e.target.value || null })} className={campo} />
            </label>
            <label className="col-span-2 flex items-center gap-3 text-base">
              <input type="checkbox" defaultChecked={item.estimado} onChange={(e) => muda({ estimado: e.target.checked })} className="h-5 w-5 accent-emerald-700" />
              Preço estimado (ainda não é o valor final)
            </label>
            <label className={`${rotulo} col-span-2`}>
              <span>Observações</span>
              <textarea defaultValue={item.observacoes ?? ""} onChange={(e) => muda({ observacoes: e.target.value || null })} className={`${campo} min-h-20`} />
            </label>
          </section>

          <section>
            {confirmarApagar ? (
              <div className="space-y-3 rounded-2xl bg-red-50 p-4">
                <p>Apagar “{item.nome}” e todos os pagamentos dele? Não dá para desfazer.</p>
                <div className="flex gap-2">
                  <button onClick={() => { obra.apagarItem(item.id); fechar(); }} className="rounded-xl bg-red-700 px-4 py-2 font-semibold text-white">
                    Apagar
                  </button>
                  <button onClick={() => setConfirmarApagar(false)} className="rounded-xl border border-stone-300 px-4 py-2">
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <button onClick={() => setConfirmarApagar(true)} className="text-red-700 underline">
                Apagar item
              </button>
            )}
          </section>
        </div>
      </aside>

      <datalist id="lista-categorias">{CATEGORIAS.map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="lista-ambientes">{AMBIENTES.map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="lista-unidades">{UNIDADES.map((c) => <option key={c} value={c} />)}</datalist>
    </>
  );
}

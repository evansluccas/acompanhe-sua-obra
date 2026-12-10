"use client";

import { ORDEM_STATUS, STATUS, type Item, type Status } from "@/lib/obra";

export type Filtro = { busca: string; status: Status | ""; categoria: string; ambiente: string };
export const filtroVazio: Filtro = { busca: "", status: "", categoria: "", ambiente: "" };

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function aplicar(itens: Item[], f: Filtro, comStatus = true) {
  const q = semAcento(f.busca.trim());
  return itens.filter(
    (i) =>
      (!q || semAcento(`${i.nome} ${i.especificacao ?? ""} ${i.fornecedor ?? ""}`).includes(q)) &&
      (!comStatus || !f.status || i.status === f.status) &&
      (!f.categoria || (i.categoria || "Sem categoria") === f.categoria) &&
      (!f.ambiente || (i.ambiente || "Geral") === f.ambiente),
  );
}

const sel = "rounded-xl border border-stone-300 bg-white px-3 py-2";

export default function Filtros({
  itens,
  filtro,
  mudar,
  comStatus = true,
}: {
  itens: Item[];
  filtro: Filtro;
  mudar: (f: Filtro) => void;
  comStatus?: boolean;
}) {
  const categorias = [...new Set(itens.map((i) => i.categoria || "Sem categoria"))].sort();
  const ambientes = [...new Set(itens.map((i) => i.ambiente || "Geral"))].sort();
  const ativo = filtro.busca || filtro.status || filtro.categoria || filtro.ambiente;
  return (
    <div className="flex flex-wrap gap-2">
      <input
        type="search"
        placeholder="Buscar item"
        value={filtro.busca}
        onChange={(e) => mudar({ ...filtro, busca: e.target.value })}
        className={`${sel} min-w-0 flex-1 basis-48`}
      />
      {comStatus && (
        <select value={filtro.status} onChange={(e) => mudar({ ...filtro, status: e.target.value as Status | "" })} className={sel}>
          <option value="">Todos os status</option>
          {ORDEM_STATUS.map((s) => (
            <option key={s} value={s}>{STATUS[s].rotulo}</option>
          ))}
        </select>
      )}
      <select value={filtro.categoria} onChange={(e) => mudar({ ...filtro, categoria: e.target.value })} className={sel}>
        <option value="">Todas as categorias</option>
        {categorias.map((c) => <option key={c}>{c}</option>)}
      </select>
      <select value={filtro.ambiente} onChange={(e) => mudar({ ...filtro, ambiente: e.target.value })} className={sel}>
        <option value="">Todos os ambientes</option>
        {ambientes.map((c) => <option key={c}>{c}</option>)}
      </select>
      {ativo && (
        <button onClick={() => mudar(filtroVazio)} className="px-2 text-stone-600 underline">
          Limpar
        </button>
      )}
    </div>
  );
}

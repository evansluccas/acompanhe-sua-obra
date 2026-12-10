"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { Item, Pagamento } from "@/lib/obra";

const COLS_ITEM =
  "id, nome, especificacao, categoria, ambiente, fornecedor, quantidade, unidade, preco_unitario, status, estimado, observacoes, ordem";
const COLS_PAG = "id, item_id, data, valor, metodo, modo, parcelas, realizado, observacao";

/** Estado da obra da pessoa logada. Tudo passa pelo RLS: só os dados dela chegam aqui. */
export function useObra() {
  const supabase = useMemo(() => criarClienteNavegador(), []);
  const [itens, setItens] = useState<Item[]>([]);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [orcamento, setOrcamento] = useState<number | null>(null);
  const [perfil, setPerfil] = useState<{ onboarding_concluido: boolean; obra_iniciada: boolean | null } | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const recarregar = useCallback(async () => {
    const [i, p, perfil] = await Promise.all([
      supabase.from("items").select(COLS_ITEM).order("ordem").order("criado_em"),
      supabase.from("payments").select(COLS_PAG).order("data"),
      supabase.from("profiles").select("orcamento, onboarding_concluido, obra_iniciada").maybeSingle(),
    ]);
    if (i.error || p.error) {
      setErro("Não conseguimos carregar seus dados. Confira a internet e recarregue a página.");
    } else {
      setItens((i.data ?? []).map((x) => ({ ...x, quantidade: Number(x.quantidade), preco_unitario: Number(x.preco_unitario) })));
      setPagamentos((p.data ?? []).map((x) => ({ ...x, valor: Number(x.valor) })));
      setOrcamento(perfil.data?.orcamento != null ? Number(perfil.data.orcamento) : null);
      if (perfil.data) setPerfil({ onboarding_concluido: perfil.data.onboarding_concluido, obra_iniciada: perfil.data.obra_iniciada });
      setErro(null);
    }
    setCarregando(false);
  }, [supabase]);

  useEffect(() => {
    // Carga inicial: o setState acontece depois do await, fora do corpo do efeito.
    const t = setTimeout(recarregar, 0);
    return () => clearTimeout(t);
  }, [recarregar]);

  const falhou = useCallback(() => setErro("Não conseguimos salvar a última mudança. Tente de novo."), []);

  async function criarItem(dados: Partial<Item>) {
    const ordem = itens.reduce((m, i) => Math.max(m, i.ordem), 0) + 1;
    const { data, error } = await supabase
      .from("items")
      .insert({ nome: "Novo item", ambiente: "Geral", quantidade: 1, unidade: "un", ...dados, ordem })
      .select(COLS_ITEM)
      .single();
    if (error) return falhou(), null;
    const novo = { ...data, quantidade: Number(data.quantidade), preco_unitario: Number(data.preco_unitario) } as Item;
    setItens((xs) => [...xs, novo]);
    return novo;
  }

  /** Atualiza na hora na tela e grava em seguida (com um pequeno atraso para digitação). */
  function atualizarItem(id: string, mudanca: Partial<Item>, imediato = false) {
    setItens((xs) => xs.map((i) => (i.id === id ? { ...i, ...mudanca } : i)));
    const grava = async () => {
      const { error } = await supabase.from("items").update(mudanca).eq("id", id);
      if (error) falhou();
    };
    const chave = `${id}:${Object.keys(mudanca).join(",")}`;
    clearTimeout(timers.current[chave]);
    if (imediato) grava();
    else timers.current[chave] = setTimeout(grava, 500);
  }

  async function apagarItem(id: string) {
    const { error } = await supabase.from("items").delete().eq("id", id);
    if (error) return falhou();
    setItens((xs) => xs.filter((i) => i.id !== id));
    setPagamentos((ps) => ps.filter((p) => p.item_id !== id));
  }

  async function adicionarPagamentos(novos: Omit<Pagamento, "id">[]) {
    const { data, error } = await supabase.from("payments").insert(novos).select(COLS_PAG);
    if (error) return falhou(), false;
    setPagamentos((ps) => [...ps, ...(data ?? []).map((x) => ({ ...x, valor: Number(x.valor) }))]);
    return true;
  }

  async function atualizarPagamento(id: string, mudanca: Partial<Pagamento>) {
    setPagamentos((ps) => ps.map((p) => (p.id === id ? { ...p, ...mudanca } : p)));
    const { error } = await supabase.from("payments").update(mudanca).eq("id", id);
    if (error) falhou();
  }

  async function apagarPagamento(id: string) {
    const { error } = await supabase.from("payments").delete().eq("id", id);
    if (error) return falhou();
    setPagamentos((ps) => ps.filter((p) => p.id !== id));
  }

  async function salvarOrcamento(valor: number | null) {
    setOrcamento(valor);
    const { data } = await supabase.auth.getClaims();
    const { error } = await supabase.from("profiles").update({ orcamento: valor }).eq("id", data?.claims?.sub ?? "");
    if (error) falhou();
  }

  async function concluirBoasVindas(obraIniciada: boolean | null) {
    const { data } = await supabase.auth.getClaims();
    const mudanca = { onboarding_concluido: true, obra_iniciada: obraIniciada, aceite_privacidade_em: new Date().toISOString() };
    const { error } = await supabase.from("profiles").update(mudanca).eq("id", data?.claims?.sub ?? "");
    if (error) return falhou();
    setPerfil({ onboarding_concluido: true, obra_iniciada: obraIniciada });
  }

  const pagamentosDo = useCallback(
    (itemId: string) => pagamentos.filter((p) => p.item_id === itemId),
    [pagamentos],
  );

  return {
    recarregar,
    itens,
    pagamentos,
    orcamento,
    perfil,
    concluirBoasVindas,
    carregando,
    erro,
    setErro,
    pagamentosDo,
    criarItem,
    atualizarItem,
    apagarItem,
    adicionarPagamentos,
    atualizarPagamento,
    apagarPagamento,
    salvarOrcamento,
  };
}

export type Obra = ReturnType<typeof useObra>;

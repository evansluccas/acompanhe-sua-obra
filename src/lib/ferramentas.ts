// Ferramentas que o assistente usa para ler e mudar a obra da pessoa.
// Tudo passa pelo cliente Supabase da própria pessoa (RLS): o assistente só enxerga e
// muda os dados de quem está conversando.
import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  STATUS,
  brl,
  faltaDo,
  gerarPagamentos,
  pagoDo,
  r2,
  statusAposPagamento,
  totalDo,
  type Item,
  type Pagamento,
} from "./obra";

const COLS_ITEM =
  "id, nome, especificacao, categoria, ambiente, fornecedor, quantidade, unidade, preco_unitario, status, estimado, observacoes, ordem";
const COLS_PAG = "id, item_id, data, valor, metodo, modo, parcelas, realizado, observacao";

const METODOS = ["pix", "cartao_credito", "cartao_debito", "dinheiro", "boleto", "transferencia"] as const;
const STATUS_VALORES = ["nao_fechado", "fechado", "pago"] as const;
const DATA = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use AAAA-MM-DD");

/** Hoje no fuso de São Paulo (o servidor roda em UTC). */
export const hojeSP = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

const campoItem = {
  nome: { type: "string" },
  especificacao: { type: "string", description: "Modelo, marca, medidas, detalhes." },
  categoria: { type: "string", description: "Ex.: Mão de obra, Marcenaria, Pisos e revestimentos, Marmoraria, Louças e metais, Iluminação, Elétrica, Hidráulica, Pintura." },
  ambiente: { type: "string", description: "Cômodo. Ex.: Sala, Cozinha, Quarto, Banheiro. Use Geral quando vale para a casa toda." },
  fornecedor: { type: "string" },
  quantidade: { type: "number" },
  unidade: { type: "string", description: "un, m², m, vb (verba), cx, rolo, lata, kg..." },
  preco_unitario: { type: "number", description: "Preço de UMA unidade, em reais. O total é quantidade × preço unitário." },
  status: { type: "string", enum: STATUS_VALORES, description: "nao_fechado = ainda orçando; fechado = contratado, falta pagar; pago." },
  estimado: { type: "boolean", description: "true se o preço ainda é uma estimativa." },
  observacoes: { type: "string" },
} as const;

const ItemNovo = z.object({
  nome: z.string().trim().min(1).max(200),
  especificacao: z.string().max(1000).optional(),
  categoria: z.string().max(80).optional(),
  ambiente: z.string().max(80).optional(),
  fornecedor: z.string().max(200).optional(),
  quantidade: z.coerce.number().positive().max(1e6).optional(),
  unidade: z.string().max(20).optional(),
  preco_unitario: z.coerce.number().min(0).max(1e8).optional(),
  status: z.enum(STATUS_VALORES).optional(),
  estimado: z.boolean().optional(),
  observacoes: z.string().max(2000).optional(),
});

const ENTRADAS = {
  resumo_obra: z.object({}),
  buscar_itens: z.object({
    texto: z.string().max(200).optional(),
    ambiente: z.string().max(80).optional(),
    categoria: z.string().max(80).optional(),
    status: z.enum(STATUS_VALORES).optional(),
  }),
  ver_item: z.object({ id: z.string().uuid() }),
  criar_itens: z.object({ itens: z.array(ItemNovo).min(1).max(60) }),
  alterar_item: ItemNovo.partial().extend({ id: z.string().uuid() }),
  apagar_item: z.object({ id: z.string().uuid(), pessoa_confirmou: z.literal(true) }),
  registrar_pagamento: z.object({
    item_id: z.string().uuid(),
    tipo: z.enum(["avista", "entrada", "parcelado"]),
    valor: z.coerce.number().positive().max(1e8),
    metodo: z.enum(METODOS),
    data: DATA.optional(),
    parcelas: z.coerce.number().int().min(2).max(48).optional(),
    ja_pago: z.boolean().optional(),
    observacao: z.string().max(300).optional(),
  }),
  alterar_pagamento: z.object({
    id: z.string().uuid(),
    valor: z.coerce.number().positive().max(1e8).optional(),
    data: DATA.nullable().optional(),
    metodo: z.enum(METODOS).optional(),
    realizado: z.boolean().optional(),
    observacao: z.string().max(300).optional(),
  }),
  apagar_pagamento: z.object({ id: z.string().uuid(), pessoa_confirmou: z.literal(true) }),
  verificar_obra: z.object({}),
  definir_orcamento: z.object({ valor: z.coerce.number().positive().max(1e9).nullable() }),
  enviar_sugestao: z.object({ texto: z.string().trim().min(1).max(2000) }),
};
export type NomeFerramenta = keyof typeof ENTRADAS;

const vazio = { type: "object", properties: {} } as const;
export const FERRAMENTAS: Anthropic.Beta.BetaTool[] = (
  [
    {
      name: "resumo_obra",
      description: "Totais da obra: custo previsto, já pago, falta pagar, orçamento, por status e por ambiente. Use para perguntas gerais sobre quanto já gastou ou falta.",
      input_schema: vazio,
    },
    {
      name: "buscar_itens",
      description: "Lista itens da obra com id, total, pago, falta e status. Filtros opcionais; texto procura no nome, especificação, fornecedor e observações, sem diferenciar acentos. Use antes de alterar algo, para achar o id certo.",
      input_schema: {
        type: "object",
        properties: {
          texto: { type: "string" },
          ambiente: { type: "string" },
          categoria: { type: "string" },
          status: { type: "string", enum: STATUS_VALORES },
        },
      },
    },
    {
      name: "ver_item",
      description: "Todos os dados de um item e a lista de pagamentos dele (com os ids dos pagamentos).",
      input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    },
    {
      name: "criar_itens",
      description: "Cria um ou mais itens (até 60 de uma vez). Use para registrar algo novo ou para importar uma lista, orçamento ou nota que a pessoa colou. Antes, confira com buscar_itens se o item já existe, para não duplicar.",
      input_schema: {
        type: "object",
        properties: { itens: { type: "array", items: { type: "object", properties: campoItem, required: ["nome"] } } },
        required: ["itens"],
      },
    },
    {
      name: "alterar_item",
      description: "Muda campos de um item existente. Mande só o id e os campos que mudam.",
      input_schema: { type: "object", properties: { id: { type: "string" }, ...campoItem }, required: ["id"] },
    },
    {
      name: "apagar_item",
      description: "Apaga um item e todos os pagamentos dele. Não tem volta. Só use depois que a pessoa disser claramente que quer apagar AQUELE item; então mande pessoa_confirmou = true.",
      input_schema: {
        type: "object",
        properties: { id: { type: "string" }, pessoa_confirmou: { type: "boolean" } },
        required: ["id", "pessoa_confirmou"],
      },
    },
    {
      name: "registrar_pagamento",
      description: "Registra pagamento de um item. tipo avista = um pagamento; entrada = sinal/parte do valor; parcelado = divide o valor total em parcelas mensais a partir da data (as que já venceram ficam como pagas). Depois ajusta o status do item sozinho (fechado ou pago). Sem data, o pagamento fica como combinado e sem data (ex.: 'na entrega').",
      input_schema: {
        type: "object",
        properties: {
          item_id: { type: "string" },
          tipo: { type: "string", enum: ["avista", "entrada", "parcelado"] },
          valor: { type: "number", description: "Em reais. No parcelado, o valor TOTAL a dividir." },
          metodo: { type: "string", enum: METODOS },
          data: { type: "string", description: "AAAA-MM-DD. No parcelado, a data da 1ª parcela." },
          parcelas: { type: "integer", description: "Só no parcelado: número de parcelas (2 a 48)." },
          ja_pago: { type: "boolean", description: "Só fora do parcelado: força pago (true) ou a pagar (false). Sem isso, data até hoje = pago." },
          observacao: { type: "string" },
        },
        required: ["item_id", "tipo", "valor", "metodo"],
      },
    },
    {
      name: "alterar_pagamento",
      description: "Muda um pagamento existente: marcar como pago (realizado true), mudar valor, data (null = sem data), forma ou observação.",
      input_schema: {
        type: "object",
        properties: {
          id: { type: "string" },
          valor: { type: "number" },
          data: { type: ["string", "null"] },
          metodo: { type: "string", enum: METODOS },
          realizado: { type: "boolean" },
          observacao: { type: "string" },
        },
        required: ["id"],
      },
    },
    {
      name: "apagar_pagamento",
      description: "Apaga um pagamento. Só depois que a pessoa confirmar; então mande pessoa_confirmou = true.",
      input_schema: {
        type: "object",
        properties: { id: { type: "string" }, pessoa_confirmou: { type: "boolean" } },
        required: ["id", "pessoa_confirmou"],
      },
    },
    {
      name: "verificar_obra",
      description: "Procura problemas na planilha: status que não bate com os pagamentos, pagamentos maiores que o total, itens sem preço, parcelas atrasadas ou sem data, possíveis duplicados. Use quando a pessoa pedir para conferir, ou depois de importar muitos itens.",
      input_schema: vazio,
    },
    {
      name: "definir_orcamento",
      description: "Define quanto a pessoa pretende gastar na obra inteira (null apaga).",
      input_schema: { type: "object", properties: { valor: { type: ["number", "null"] } }, required: ["valor"] },
    },
    {
      name: "enviar_sugestao",
      description: "Manda para a equipe do app uma reclamação, problema ou ideia de melhoria que a pessoa contou. Resuma com as palavras dela. Pergunte antes se ela quer que você envie.",
      input_schema: { type: "object", properties: { texto: { type: "string" } }, required: ["texto"] },
    },
  ] as Anthropic.Beta.BetaTool[]
).map((f) => ({ ...f, eager_input_streaming: true }));

type Resultado = { conteudo: string; erro?: boolean; acao?: string; mudou?: boolean };

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const num = <T extends { quantidade: unknown; preco_unitario: unknown }>(x: T) => ({
  ...x,
  quantidade: Number(x.quantidade),
  preco_unitario: Number(x.preco_unitario),
});

async function carregar(sb: SupabaseClient) {
  const [i, p] = await Promise.all([
    sb.from("items").select(COLS_ITEM).order("ordem"),
    sb.from("payments").select(COLS_PAG),
  ]);
  if (i.error || p.error) throw new Error("falha ao ler a obra");
  const itens = (i.data ?? []).map(num) as Item[];
  const pags = (p.data ?? []).map((x) => ({ ...x, valor: Number(x.valor) })) as Pagamento[];
  const doItem = (id: string) => pags.filter((x) => x.item_id === id);
  return { itens, pags, doItem };
}

const linhaItem = (it: Item, ps: Pagamento[]) => ({
  id: it.id,
  nome: it.nome,
  ambiente: it.ambiente,
  categoria: it.categoria,
  qtd: `${it.quantidade} ${it.unidade ?? ""}`.trim(),
  preco_unitario: it.preco_unitario,
  total: totalDo(it),
  pago: pagoDo(it, ps),
  falta: faltaDo(it, ps),
  status: it.status,
  ...(it.estimado ? { estimado: true } : {}),
  ...(it.fornecedor ? { fornecedor: it.fornecedor } : {}),
});

export async function executar(sb: SupabaseClient, nome: string, entrada: unknown): Promise<Resultado> {
  const esquema = ENTRADAS[nome as NomeFerramenta];
  if (!esquema) return { conteudo: `Ferramenta desconhecida: ${nome}`, erro: true };
  const ok = esquema.safeParse(entrada ?? {});
  if (!ok.success) {
    return { conteudo: `Entrada inválida: ${z.prettifyError(ok.error)}. Recebido: ${JSON.stringify(entrada)}`, erro: true };
  }
  const a = ok.data as Record<string, unknown>;
  const hoje = hojeSP();
  const json = (x: unknown) => JSON.stringify(x);

  switch (nome as NomeFerramenta) {
    case "resumo_obra": {
      const { itens, doItem } = await carregar(sb);
      const { data: perfil } = await sb.from("profiles").select("orcamento").maybeSingle();
      const soma = (xs: Item[], f: (i: Item) => number) => r2(xs.reduce((s, i) => s + f(i), 0));
      const total = soma(itens, totalDo);
      const pago = soma(itens, (i) => pagoDo(i, doItem(i.id)));
      const porStatus = Object.fromEntries(
        Object.entries(STATUS).map(([k, v]) => {
          const xs = itens.filter((i) => i.status === k);
          return [v.rotulo, { itens: xs.length, total: soma(xs, totalDo) }];
        }),
      );
      const ambientes = [...new Set(itens.map((i) => i.ambiente ?? "Geral"))].map((amb) => {
        const xs = itens.filter((i) => (i.ambiente ?? "Geral") === amb);
        return { ambiente: amb, total: soma(xs, totalDo), pago: soma(xs, (i) => pagoDo(i, doItem(i.id))) };
      });
      return {
        conteudo: json({
          hoje,
          itens: itens.length,
          custo_previsto: total,
          ja_pago: pago,
          falta_pagar: r2(total - pago),
          orcamento: perfil?.orcamento != null ? Number(perfil.orcamento) : null,
          por_status: porStatus,
          por_ambiente: ambientes,
        }),
      };
    }

    case "buscar_itens": {
      const { itens, doItem } = await carregar(sb);
      const t = a.texto ? semAcento(String(a.texto)) : null;
      const igual = (x: string | null, y: unknown) => y == null || semAcento(x ?? "") === semAcento(String(y));
      const achados = itens.filter(
        (i) =>
          igual(i.ambiente, a.ambiente) &&
          igual(i.categoria, a.categoria) &&
          (a.status == null || i.status === a.status) &&
          (!t || semAcento([i.nome, i.especificacao, i.fornecedor, i.observacoes].join(" ")).includes(t)),
      );
      return {
        conteudo: json({
          encontrados: achados.length,
          itens: achados.slice(0, 150).map((i) => linhaItem(i, doItem(i.id))),
          ...(achados.length > 150 ? { aviso: "Mostrando só os 150 primeiros; use um filtro." } : {}),
        }),
      };
    }

    case "ver_item": {
      const { data: it } = await sb.from("items").select(COLS_ITEM).eq("id", a.id).maybeSingle();
      if (!it) return { conteudo: "Item não encontrado.", erro: true };
      const { data: ps } = await sb.from("payments").select(COLS_PAG).eq("item_id", a.id).order("data");
      const pags = (ps ?? []).map((x) => ({ ...x, valor: Number(x.valor) })) as Pagamento[];
      const item = num(it) as Item;
      return { conteudo: json({ ...item, ...linhaItem(item, pags), pagamentos: pags, hoje }) };
    }

    case "criar_itens": {
      const lista = (a.itens as z.infer<typeof ItemNovo>[]).map((x) => ({
        ambiente: "Geral",
        quantidade: 1,
        unidade: "un",
        preco_unitario: 0,
        ...x,
      }));
      const { data: ult } = await sb.from("items").select("ordem").order("ordem", { ascending: false }).limit(1);
      let ordem = ult?.[0]?.ordem ?? 0;
      const { data, error } = await sb
        .from("items")
        .insert(lista.map((x) => ({ ...x, ordem: ++ordem })))
        .select("id, nome, quantidade, preco_unitario");
      if (error) return { conteudo: `Não consegui criar: ${error.message}`, erro: true };
      const total = r2(lista.reduce((s, x) => s + x.quantidade * x.preco_unitario, 0));
      return {
        conteudo: json({ criados: data }),
        acao: data.length === 1 ? `Item criado: ${data[0].nome}` : `${data.length} itens criados (${brl(total)})`,
        mudou: true,
      };
    }

    case "alterar_item": {
      const { id, ...campos } = a as { id: string } & Record<string, unknown>;
      if (Object.keys(campos).length === 0) return { conteudo: "Nada para mudar.", erro: true };
      const { data, error } = await sb.from("items").update(campos).eq("id", id).select("nome").maybeSingle();
      if (error || !data) return { conteudo: error ? `Não consegui alterar: ${error.message}` : "Item não encontrado.", erro: true };
      return { conteudo: "Alterado.", acao: `Item alterado: ${data.nome}`, mudou: true };
    }

    case "apagar_item": {
      const { data, error } = await sb.from("items").delete().eq("id", a.id).select("nome").maybeSingle();
      if (error || !data) return { conteudo: error ? `Não consegui apagar: ${error.message}` : "Item não encontrado.", erro: true };
      return { conteudo: "Apagado.", acao: `Item apagado: ${data.nome}`, mudou: true };
    }

    case "registrar_pagamento": {
      const { data: it } = await sb.from("items").select(COLS_ITEM).eq("id", a.item_id).maybeSingle();
      if (!it) return { conteudo: "Item não encontrado.", erro: true };
      const item = num(it) as Item;
      if (a.tipo === "parcelado" && !a.data) return { conteudo: "No parcelado, informe a data da 1ª parcela.", erro: true };
      const novos = gerarPagamentos({
        itemId: item.id,
        tipo: a.tipo as "avista" | "entrada" | "parcelado",
        valor: Number(a.valor),
        data: (a.data as string | undefined) ?? null,
        metodo: a.metodo as (typeof METODOS)[number],
        parcelas: a.parcelas as number | undefined,
        hoje,
        realizado: a.ja_pago as boolean | undefined,
        observacao: (a.observacao as string | undefined) ?? null,
      });
      const { error } = await sb.from("payments").insert(novos);
      if (error) return { conteudo: `Não consegui registrar: ${error.message}`, erro: true };
      const { data: todos } = await sb.from("payments").select("valor, realizado").eq("item_id", item.id);
      const novoStatus = statusAposPagamento(item, (todos ?? []).map((p) => ({ ...p, valor: Number(p.valor) })));
      if (novoStatus) await sb.from("items").update({ status: novoStatus }).eq("id", item.id);
      const descricao =
        novos.length > 1 ? `${novos.length}× de ${brl(novos[0].valor)}` : `${brl(novos[0].valor)}${novos[0].realizado ? "" : " a pagar"}`;
      return {
        conteudo: json({ pagamentos_criados: novos, status_do_item: novoStatus ?? item.status }),
        acao: `Pagamento registrado em ${item.nome}: ${descricao}`,
        mudou: true,
      };
    }

    case "alterar_pagamento": {
      const { id, ...campos } = a as { id: string } & Record<string, unknown>;
      if (Object.keys(campos).length === 0) return { conteudo: "Nada para mudar.", erro: true };
      const { data, error } = await sb.from("payments").update(campos).eq("id", id).select("item_id, valor, realizado").maybeSingle();
      if (error || !data) return { conteudo: error ? `Não consegui alterar: ${error.message}` : "Pagamento não encontrado.", erro: true };
      // Se o pagamento foi marcado como feito, o item pode ter ficado quitado.
      const { data: it } = await sb.from("items").select(COLS_ITEM).eq("id", data.item_id).maybeSingle();
      let status: string | null = null;
      if (it && campos.realizado === true) {
        const { data: todos } = await sb.from("payments").select("valor, realizado").eq("item_id", data.item_id);
        status = statusAposPagamento(num(it) as Item, (todos ?? []).map((p) => ({ ...p, valor: Number(p.valor) })));
        if (status) await sb.from("items").update({ status }).eq("id", data.item_id);
      }
      return {
        conteudo: json({ alterado: true, ...(status ? { status_do_item: status } : {}) }),
        acao: `Pagamento alterado${it ? ` em ${it.nome}` : ""}${campos.realizado === true ? ": marcado como pago" : ""}`,
        mudou: true,
      };
    }

    case "apagar_pagamento": {
      const { data, error } = await sb.from("payments").delete().eq("id", a.id).select("valor").maybeSingle();
      if (error || !data) return { conteudo: error ? `Não consegui apagar: ${error.message}` : "Pagamento não encontrado.", erro: true };
      return { conteudo: "Apagado.", acao: `Pagamento de ${brl(Number(data.valor))} apagado`, mudou: true };
    }

    case "verificar_obra": {
      const { itens, doItem } = await carregar(sb);
      const avisos: string[] = [];
      const vistos = new Map<string, string>();
      for (const i of itens) {
        const ps = doItem(i.id);
        const feito = r2(ps.filter((p) => p.realizado).reduce((s, p) => s + p.valor, 0));
        const total = totalDo(i);
        const ref = `"${i.nome}" (${i.ambiente ?? "Geral"}, id ${i.id})`;
        if (i.status === "pago" && ps.length > 0 && feito < total - 0.01)
          avisos.push(`${ref} está como Pago, mas os pagamentos feitos somam ${brl(feito)} de ${brl(total)}.`);
        if (feito > total + 0.01) avisos.push(`${ref}: já pagou ${brl(feito)}, mais que o total ${brl(total)}. O preço pode estar desatualizado.`);
        if (i.status === "nao_fechado" && feito > 0) avisos.push(`${ref} está como Não fechado, mas já tem pagamento feito.`);
        if (i.status !== "nao_fechado" && total === 0) avisos.push(`${ref} está fechado ou pago, mas sem preço.`);
        if (i.status === "pago" && i.estimado) avisos.push(`${ref} está pago, mas o preço ainda está marcado como estimado.`);
        for (const p of ps.filter((p) => !p.realizado)) {
          if (p.data && p.data < hoje) avisos.push(`${ref}: pagamento de ${brl(p.valor)} venceu em ${p.data} e não está marcado como pago.`);
          if (!p.data) avisos.push(`${ref}: pagamento de ${brl(p.valor)} ainda sem data.`);
        }
        const chave = `${semAcento(i.nome)}|${semAcento(i.ambiente ?? "")}`;
        if (vistos.has(chave)) avisos.push(`${ref} parece repetido (mesmo nome e ambiente de outro item, id ${vistos.get(chave)}).`);
        else vistos.set(chave, i.id);
      }
      return {
        conteudo: json({ itens_conferidos: itens.length, avisos: avisos.slice(0, 60), total_de_avisos: avisos.length }),
      };
    }

    case "enviar_sugestao": {
      const { error } = await sb.from("sugestoes").insert({ texto: a.texto, origem: "assistente" });
      if (error) return { conteudo: `Não consegui enviar: ${error.message}`, erro: true };
      return { conteudo: "Enviado para a equipe.", acao: "Sugestão enviada para a equipe do app" };
    }

    case "definir_orcamento": {
      const { data: c } = await sb.auth.getClaims();
      const { error } = await sb.from("profiles").update({ orcamento: a.valor }).eq("id", c?.claims?.sub ?? "");
      if (error) return { conteudo: `Não consegui salvar: ${error.message}`, erro: true };
      return {
        conteudo: "Salvo.",
        acao: a.valor == null ? "Orçamento apagado" : `Orçamento definido: ${brl(Number(a.valor))}`,
        mudou: true,
      };
    }
  }
}

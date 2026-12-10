import Anthropic from "@anthropic-ai/sdk";
import { criarClienteAdmin, criarClienteServidor } from "@/lib/supabase/server";
import { INSTRUCOES, LIMITE_DIARIO_GERAL, LIMITE_DIARIO_MENSAGENS, MAX_VOLTAS, MODELO } from "@/lib/assistente";
import { FERRAMENTAS, executar, hojeSP } from "@/lib/ferramentas";

export const maxDuration = 300;

// Pesquisa de preços: busca na internet feita nos servidores da Anthropic, poucas por mensagem.
const BUSCA_WEB = {
  type: "web_search_20260209",
  name: "web_search",
  max_uses: 4,
  user_location: { type: "approximate", country: "BR", region: "São Paulo", city: "São Paulo", timezone: "America/Sao_Paulo" },
} as const;

type Anexo = { tipo: "imagem" | "pdf"; media_type: string; dados: string; nome?: string };
type Mensagem = { role: "user" | "assistant"; content: string; anexos?: Anexo[] };

const TIPOS_IMAGEM = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
const MAX_ANEXOS = 4;
const MAX_BASE64 = 4.4 * 1024 * 1024;

/** Só a mensagem nova pode trazer arquivos; viram blocos de imagem ou documento antes do texto. */
function blocosDosAnexos(anexos: unknown): Anthropic.Beta.BetaContentBlockParam[] | null {
  if (!Array.isArray(anexos) || anexos.length === 0) return [];
  if (anexos.length > MAX_ANEXOS) return null;
  let total = 0;
  const blocos: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const a of anexos as Anexo[]) {
    if (typeof a?.dados !== "string" || !/^[A-Za-z0-9+/=]+$/.test(a.dados)) return null;
    total += a.dados.length;
    if (total > MAX_BASE64) return null;
    if (a.tipo === "imagem" && (TIPOS_IMAGEM as readonly string[]).includes(a.media_type)) {
      blocos.push({ type: "image", source: { type: "base64", media_type: a.media_type as (typeof TIPOS_IMAGEM)[number], data: a.dados } });
    } else if (a.tipo === "pdf" && a.media_type === "application/pdf") {
      blocos.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: a.dados } });
    } else return null;
  }
  return blocos;
}

function resposta(status: number, mensagem: string) {
  return Response.json({ erro: mensagem }, { status });
}

export async function POST(request: Request) {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return resposta(401, "Entre de novo para usar o assistente.");

  if (!process.env.ANTHROPIC_API_KEY) {
    return resposta(503, "O assistente ainda não foi ativado. Tente mais tarde.");
  }

  const corpo = (await request.json().catch(() => null)) as { mensagens?: Mensagem[] } | null;
  const mensagens = (corpo?.mensagens ?? [])
    .filter(
      (m) =>
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0,
    )
    .slice(-30)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 20000) }));
  if (mensagens.length === 0 || mensagens[mensagens.length - 1].role !== "user") {
    return resposta(400, "Escreva uma mensagem.");
  }
  const anexos = blocosDosAnexos(corpo?.mensagens?.at(-1)?.anexos);
  if (anexos === null) return resposta(400, "Não consegui receber os arquivos. Mande foto ou PDF, até 4 por vez.");

  // Limite diário por pessoa, para o crédito mensal render para todos.
  const admin = criarClienteAdmin();
  const inicioDoDia = new Date();
  inicioDoDia.setHours(0, 0, 0, 0);
  const desde = inicioDoDia.toISOString();
  const [{ count, error: erroContagem }, { count: totalHoje, error: erroTotal }] = await Promise.all([
    admin
      .from("ai_usage")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("criado_em", desde),
    admin.from("ai_usage").select("id", { count: "exact", head: true }).gte("criado_em", desde),
  ]);
  if (erroContagem || erroTotal) {
    console.error("assistente: falha ao contar uso", erroContagem ?? erroTotal);
    return resposta(503, "O assistente está indisponível agora. Tente de novo mais tarde.");
  }
  if ((totalHoje ?? 0) >= LIMITE_DIARIO_GERAL) {
    return resposta(429, "O assistente teve muito uso hoje e está descansando. Volta amanhã.");
  }
  if ((count ?? 0) >= LIMITE_DIARIO_MENSAGENS) {
    return resposta(429, "Você chegou ao limite de mensagens de hoje. Amanhã o assistente volta.");
  }

  // Chaves criadas fora de um workspace do Console exigem o ID do workspace em cada pedido.
  const workspace = process.env.ANTHROPIC_WORKSPACE_ID;
  const client = new Anthropic(
    workspace ? { defaultHeaders: { "anthropic-workspace-id": workspace } } : {},
  );
  const conversa: Anthropic.Beta.BetaMessageParam[] = mensagens;
  if (anexos.length) {
    const ultima = conversa[conversa.length - 1];
    conversa[conversa.length - 1] = { role: "user", content: [...anexos, { type: "text", text: ultima.content as string }] };
  }
  const encoder = new TextEncoder();
  const corpoResposta = new ReadableStream<Uint8Array>({
    async start(controller) {
      // Uma linha JSON por evento: {texto} pedaço da resposta, {acao} o que foi mudado, {mudou} recarregar telas.
      const enviar = (x: object) => controller.enqueue(encoder.encode(JSON.stringify(x) + "\n"));
      const uso = { entrada: 0, saida: 0, modelo: MODELO };
      let mudou = false;
      try {
        let tentativasJson = 0;
        for (let volta = 0; volta < MAX_VOLTAS; volta++) {
          const stream = client.beta.messages.stream({
            model: MODELO,
            max_tokens: 16000,
            thinking: { type: "adaptive" },
            output_config: { effort: "medium" },
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            cache_control: { type: "ephemeral" },
            system: `${INSTRUCOES}\n\nHoje é ${hojeSP()}.`,
            tools: [...FERRAMENTAS, BUSCA_WEB],
            messages: conversa,
          });
          stream.on("text", (t) => enviar({ texto: t }));

          let final: Anthropic.Beta.BetaMessage;
          try {
            final = await stream.finalMessage();
            tentativasJson = 0;
          } catch (erro) {
            // Entrada de ferramenta ilegível ou conexão caída no meio: refaz a volta.
            if (erro instanceof Anthropic.APIError || tentativasJson++ >= 2) throw erro;
            volta--;
            continue;
          }
          uso.modelo = final.model;
          uso.entrada +=
            final.usage.input_tokens + (final.usage.cache_read_input_tokens ?? 0) + (final.usage.cache_creation_input_tokens ?? 0);
          uso.saida += final.usage.output_tokens;

          if (final.stop_reason === "refusal") {
            enviar({ texto: "\n\nDesculpe, não consigo ajudar com esse pedido." });
            break;
          }
          for (const b of final.content) {
            if (b.type === "server_tool_use" && b.name === "web_search") {
              const q = (b.input as { query?: string })?.query;
              enviar({ busca: q ? `Pesquisei na internet: ${q}` : "Pesquisei na internet" });
            }
          }
          if (final.stop_reason === "pause_turn") {
            conversa.push({ role: "assistant", content: final.content });
            continue;
          }
          const pedidos = final.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
          if (pedidos.length === 0) break;
          if (final.stop_reason === "max_tokens") {
            enviar({ texto: "\n\nA resposta ficou longa demais. Tente pedir em partes menores." });
            break;
          }

          conversa.push({ role: "assistant", content: final.content });
          const resultados: Anthropic.Beta.BetaToolResultBlockParam[] = [];
          for (const pedido of pedidos) {
            let r: Awaited<ReturnType<typeof executar>>;
            try {
              r = await executar(supabase, pedido.name, pedido.input);
            } catch (erro) {
              console.error("assistente: ferramenta", pedido.name, erro);
              r = { conteudo: "Falha ao acessar os dados. Tente de novo.", erro: true };
            }
            if (r.acao) enviar({ acao: r.acao });
            if (r.mudou) mudou = true;
            resultados.push({ type: "tool_result", tool_use_id: pedido.id, content: r.conteudo, ...(r.erro ? { is_error: true } : {}) });
          }
          conversa.push({ role: "user", content: resultados });
          if (volta === MAX_VOLTAS - 1) enviar({ texto: "\n\nParei aqui para não demorar demais. Peça para eu continuar, se precisar." });
        }
      } catch (erro) {
        console.error("assistente", erro);
        const texto =
          erro instanceof Anthropic.RateLimitError
            ? "O assistente está muito ocupado agora. Tente de novo em um minuto."
            : erro instanceof Anthropic.APIError && erro.status === 400
              ? "O crédito do assistente acabou neste mês ou houve um problema no pedido. Avise o administrador."
              : "Tive um problema para responder. Tente de novo.";
        enviar({ texto: `\n\n${texto}` });
      } finally {
        if (mudou) enviar({ mudou: true });
        const { error: erroRegistro } = await admin.from("ai_usage").insert({
          user_id: userId,
          modelo: uso.modelo,
          tokens_entrada: uso.entrada,
          tokens_saida: uso.saida,
        });
        if (erroRegistro) console.error("assistente: falha ao registrar uso", erroRegistro);
        controller.close();
      }
    },
  });

  return new Response(corpoResposta, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

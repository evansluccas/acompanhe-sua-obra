import Anthropic from "@anthropic-ai/sdk";
import { criarClienteAdmin, criarClienteServidor } from "@/lib/supabase/server";
import { INSTRUCOES, LIMITE_DIARIO_GERAL, LIMITE_DIARIO_MENSAGENS, MODELO } from "@/lib/assistente";

type Mensagem = { role: "user" | "assistant"; content: string };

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
    .map((m) => ({ role: m.role, content: m.content.slice(0, 8000) }));
  if (mensagens.length === 0 || mensagens[mensagens.length - 1].role !== "user") {
    return resposta(400, "Escreva uma mensagem.");
  }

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
  const stream = client.beta.messages.stream({
    model: MODELO,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    cache_control: { type: "ephemeral" },
    system: INSTRUCOES,
    messages: mensagens,
  });

  const encoder = new TextEncoder();
  const corpoResposta = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const evento of stream) {
          if (evento.type === "content_block_delta" && evento.delta.type === "text_delta") {
            controller.enqueue(encoder.encode(evento.delta.text));
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") {
          controller.enqueue(encoder.encode("\n\nDesculpe, não consigo ajudar com esse pedido."));
        }
        const { error: erroRegistro } = await admin.from("ai_usage").insert({
          user_id: userId,
          modelo: final.model,
          tokens_entrada:
            final.usage.input_tokens +
            (final.usage.cache_read_input_tokens ?? 0) +
            (final.usage.cache_creation_input_tokens ?? 0),
          tokens_saida: final.usage.output_tokens,
        });
        if (erroRegistro) console.error("assistente: falha ao registrar uso", erroRegistro);
      } catch (erro) {
        console.error("assistente", erro);
        const texto =
          erro instanceof Anthropic.RateLimitError
            ? "O assistente está muito ocupado agora. Tente de novo em um minuto."
            : erro instanceof Anthropic.APIError && erro.status === 400
              ? "O crédito do assistente acabou neste mês ou houve um problema no pedido. Avise o administrador."
              : "Tive um problema para responder. Tente de novo.";
        controller.enqueue(encoder.encode(`\n\n${texto}`));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(corpoResposta, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

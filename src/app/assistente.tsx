"use client";

import { useEffect, useRef, useState } from "react";

type Mensagem = { role: "user" | "assistant"; content: string; acoes?: string[] };

const SUGESTOES = [
  "Quanto já paguei e quanto falta?",
  "Confira minha planilha e veja se tem algo errado",
  "Quais pagamentos vencem este mês?",
];

/** Texto que volta para o modelo: inclui o que foi mudado, para ele lembrar nas próximas mensagens. */
const paraHistorico = (m: Mensagem) => ({
  role: m.role,
  content: m.acoes?.length ? `${m.content}\n\n[registro automático: ${m.acoes.join("; ")}]` : m.content,
});

export default function Assistente({ aoMudar }: { aoMudar?: () => void }) {
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [texto, setTexto] = useState("");
  const [respondendo, setRespondendo] = useState(false);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fim.current?.scrollIntoView({ block: "nearest" });
  }, [mensagens]);

  async function enviar(pergunta: string) {
    pergunta = pergunta.trim();
    if (!pergunta || respondendo) return;
    const historico: Mensagem[] = [...mensagens, { role: "user", content: pergunta }];
    let resposta: Mensagem = { role: "assistant", content: "", acoes: [] };
    const mostrar = () => setMensagens([...historico, resposta]);
    mostrar();
    setTexto("");
    setRespondendo(true);

    try {
      const r = await fetch("/api/assistente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensagens: historico.map(paraHistorico) }),
      });
      if (!r.ok || !r.body) {
        const { erro } = await r.json().catch(() => ({ erro: "Tente de novo." }));
        resposta = { ...resposta, content: erro };
        return mostrar();
      }
      const leitor = r.body.getReader();
      const decoder = new TextDecoder();
      let resto = "";
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) break;
        resto += decoder.decode(value, { stream: true });
        const linhas = resto.split("\n");
        resto = linhas.pop() ?? "";
        for (const linha of linhas) {
          if (!linha) continue;
          const ev = JSON.parse(linha) as { texto?: string; acao?: string; mudou?: boolean };
          if (ev.texto) resposta = { ...resposta, content: resposta.content + ev.texto };
          if (ev.acao) resposta = { ...resposta, acoes: [...(resposta.acoes ?? []), ev.acao] };
          if (ev.mudou) aoMudar?.();
        }
        mostrar();
      }
    } catch {
      resposta = { ...resposta, content: resposta.content + "\n\nSem conexão. Confira a internet e tente de novo." };
      mostrar();
    } finally {
      setRespondendo(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-xl font-semibold">Assistente</h2>
      <div className="space-y-3">
        {mensagens.length === 0 && (
          <div className="space-y-3 text-stone-600">
            <p>
              Converse como se fosse com uma pessoa. Eu consulto e atualizo sua obra por você: registro
              pagamentos, crio itens, corrijo valores e confiro se está tudo certo. Também dá para colar
              aqui um orçamento ou uma lista de compras.
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGESTOES.map((s) => (
                <button
                  key={s}
                  onClick={() => enviar(s)}
                  className="rounded-full border border-emerald-700 px-4 py-2 text-left text-emerald-800"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {mensagens.map((m, i) => (
          <div key={i} className={m.role === "user" ? "ml-8" : "mr-8"}>
            <p className={`whitespace-pre-wrap rounded-2xl p-4 ${m.role === "user" ? "bg-emerald-50" : "bg-stone-100"}`}>
              {m.content || (m.acoes?.length ? "" : "…")}
            </p>
            {m.acoes && m.acoes.length > 0 && (
              <ul className="mt-2 space-y-1">
                {m.acoes.map((a, k) => (
                  <li key={k} className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-base text-emerald-900">
                    ✓ {a}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        <div ref={fim} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar(texto);
        }}
        className="flex items-end gap-2"
      >
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && texto.length < 200 && !texto.includes("\n")) {
              e.preventDefault();
              enviar(texto);
            }
          }}
          rows={texto.includes("\n") || texto.length > 60 ? 5 : 1}
          placeholder="Escreva ou cole aqui"
          aria-label="Mensagem para o assistente"
          className="flex-1 resize-none rounded-xl border border-stone-300 px-4 py-3"
        />
        <button
          disabled={respondendo || !texto.trim()}
          className="rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white disabled:opacity-60"
        >
          {respondendo ? "…" : "Enviar"}
        </button>
      </form>
    </section>
  );
}

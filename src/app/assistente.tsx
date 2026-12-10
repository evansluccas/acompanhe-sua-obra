"use client";

import { useState } from "react";

type Mensagem = { role: "user" | "assistant"; content: string };

export default function Assistente() {
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [texto, setTexto] = useState("");
  const [respondendo, setRespondendo] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const pergunta = texto.trim();
    if (!pergunta || respondendo) return;
    const historico: Mensagem[] = [...mensagens, { role: "user", content: pergunta }];
    setMensagens([...historico, { role: "assistant", content: "" }]);
    setTexto("");
    setRespondendo(true);

    const atualizar = (conteudo: string) =>
      setMensagens([...historico, { role: "assistant", content: conteudo }]);

    try {
      const r = await fetch("/api/assistente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensagens: historico }),
      });
      if (!r.ok || !r.body) {
        const { erro } = await r.json().catch(() => ({ erro: "Tente de novo." }));
        atualizar(erro);
        return;
      }
      const leitor = r.body.getReader();
      const decoder = new TextDecoder();
      let acumulado = "";
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) break;
        acumulado += decoder.decode(value, { stream: true });
        atualizar(acumulado);
      }
    } catch {
      atualizar("Sem conexão. Confira a internet e tente de novo.");
    } finally {
      setRespondendo(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-xl font-semibold">Assistente</h2>
      <div className="space-y-3">
        {mensagens.length === 0 && (
          <p className="text-stone-600">
            Pergunte o que quiser sobre a organização da sua obra. Por exemplo: “Como registro uma
            compra parcelada?”
          </p>
        )}
        {mensagens.map((m, i) => (
          <p
            key={i}
            className={`whitespace-pre-wrap rounded-2xl p-4 ${
              m.role === "user" ? "ml-8 bg-emerald-50" : "mr-8 bg-stone-100"
            }`}
          >
            {m.content || "…"}
          </p>
        ))}
      </div>
      <form onSubmit={enviar} className="flex gap-2">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Escreva sua pergunta"
          className="flex-1 rounded-xl border border-stone-300 px-4 py-3"
        />
        <button
          disabled={respondendo || !texto.trim()}
          className="rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white disabled:opacity-60"
        >
          Enviar
        </button>
      </form>
    </section>
  );
}

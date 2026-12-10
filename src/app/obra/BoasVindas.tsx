"use client";

import { useState } from "react";
import type { Obra } from "./useObra";

export type Comeco = "documento" | "conversa" | "manual";

const opcao = "w-full rounded-2xl border-2 border-stone-200 bg-white p-4 text-left hover:border-emerald-600";

/** Três passos curtos no primeiro acesso: como funciona + privacidade, se a obra começou, por onde começar. */
export default function BoasVindas({ obra, comecar }: { obra: Obra; comecar: (c: Comeco) => void }) {
  const [passo, setPasso] = useState(1);
  const [aceite, setAceite] = useState(false);
  const [iniciada, setIniciada] = useState<boolean | null>(null);

  async function escolher(c: Comeco) {
    await obra.concluirBoasVindas(iniciada);
    comecar(c);
  }

  return (
    <section className="space-y-5 rounded-2xl bg-white p-6 shadow-sm" aria-labelledby="boas-vindas">
      <p className="text-base text-stone-500">Passo {passo} de 3</p>

      {passo === 1 && (
        <>
          <h2 id="boas-vindas" className="text-2xl font-semibold">Boas-vindas!</h2>
          <p className="text-lg">Aqui você organiza os gastos da reforma num lugar só:</p>
          <ul className="space-y-2 text-lg">
            <li>📋 <b>Itens:</b> tudo o que vai comprar ou contratar, com o preço.</li>
            <li>💳 <b>Pagamentos:</b> o que já pagou e o que ainda vai pagar, até parcelado.</li>
            <li>💬 <b>Assistente:</b> escreva, fale ou mande uma foto de um orçamento, e ele anota para você.</li>
          </ul>
          <div className="space-y-2 rounded-xl bg-stone-100 p-4 text-base text-stone-700">
            <p className="font-semibold">Sobre os seus dados</p>
            <p>Só você vê a sua obra. Nem o síndico nem os vizinhos têm acesso.</p>
            <p>
              Quando você usa o assistente, o que escreve e os arquivos que manda vão para a Anthropic, a
              empresa que faz o assistente (Claude), só para ele responder. O app não guarda as fotos e os
              arquivos; guarda só os itens e pagamentos que você confirmar.
            </p>
          </div>
          <label className="flex items-center gap-3 text-lg">
            <input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} className="h-6 w-6" />
            Entendi e concordo
          </label>
          <button
            disabled={!aceite}
            onClick={() => setPasso(2)}
            className="w-full rounded-xl bg-emerald-700 px-5 py-4 text-lg font-semibold text-white disabled:opacity-50"
          >
            Continuar
          </button>
        </>
      )}

      {passo === 2 && (
        <>
          <h2 id="boas-vindas" className="text-2xl font-semibold">A sua obra já começou?</h2>
          <div className="space-y-3">
            {[
              [true, "Sim, já começou", "Já tem coisa comprada, contratada ou paga."],
              [false, "Ainda não", "Estou planejando e pedindo orçamentos."],
            ].map(([v, t, d]) => (
              <button
                key={String(v)}
                onClick={() => {
                  setIniciada(v as boolean);
                  setPasso(3);
                }}
                className={opcao}
              >
                <span className="block text-lg font-semibold">{t as string}</span>
                <span className="text-stone-600">{d as string}</span>
              </button>
            ))}
          </div>
          <button onClick={() => setPasso(1)} className="underline">Voltar</button>
        </>
      )}

      {passo === 3 && (
        <>
          <h2 id="boas-vindas" className="text-2xl font-semibold">Como prefere começar?</h2>
          <div className="space-y-3">
            <button onClick={() => escolher("documento")} className={opcao}>
              <span className="block text-lg font-semibold">📷 Tenho um orçamento, nota ou planilha</span>
              <span className="text-stone-600">Mande uma foto ou um PDF. O assistente lê e cadastra para você conferir.</span>
            </button>
            <button onClick={() => escolher("conversa")} className={opcao}>
              <span className="block text-lg font-semibold">💬 Quero contar para o assistente</span>
              <span className="text-stone-600">Ele faz perguntas simples, uma de cada vez, e vai anotando.</span>
            </button>
            <button onClick={() => escolher("manual")} className={opcao}>
              <span className="block text-lg font-semibold">✍️ Prefiro cadastrar eu mesmo</span>
              <span className="text-stone-600">Abre a lista de itens para você preencher.</span>
            </button>
          </div>
          <button onClick={() => setPasso(2)} className="underline">Voltar</button>
        </>
      )}
    </section>
  );
}

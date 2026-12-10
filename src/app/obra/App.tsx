"use client";

import Link from "next/link";
import { useState } from "react";
import Assistente from "../assistente";
import BoasVindas, { type Comeco } from "./BoasVindas";
import ItemDetalhe from "./ItemDetalhe";
import Kanban from "./Kanban";
import Painel from "./Painel";
import Sugestao from "./Sugestao";
import Tabela from "./Tabela";
import { useObra } from "./useObra";

type Aba = "painel" | "itens" | "kanban" | "assistente";
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "painel", rotulo: "Painel" },
  { id: "itens", rotulo: "Itens" },
  { id: "kanban", rotulo: "Kanban" },
  { id: "assistente", rotulo: "Assistente" },
];

export default function App() {
  const obra = useObra();
  const [aba, setAba] = useState<Aba>("painel");
  const [aberto, setAberto] = useState<string | null>(null);
  const [comeco, setComeco] = useState<Comeco | null>(null);

  function comecar(c: Comeco) {
    setComeco(c);
    setAba(c === "manual" ? "itens" : "assistente");
  }

  async function novoItem() {
    const item = await obra.criarItem({});
    if (item) setAberto(item.id);
  }

  if (obra.perfil && !obra.perfil.onboarding_concluido) {
    return <BoasVindas obra={obra} comecar={comecar} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <nav className="flex w-full min-w-0 gap-1 border-b border-linha sm:w-auto sm:flex-1 sm:gap-6" aria-label="Visões">
          {ABAS.map((a) => (
            <button
              key={a.id}
              onClick={() => setAba(a.id)}
              aria-current={aba === a.id ? "page" : undefined}
              className={`-mb-px min-w-0 flex-1 border-b-2 px-1 py-3 text-base font-medium sm:flex-none sm:text-lg ${aba === a.id ? "border-ink text-ink" : "border-transparent text-ink/55 hover:text-ink"}`}
            >
              {a.rotulo}
            </button>
          ))}
        </nav>
        {aba !== "assistente" && (
          <button onClick={novoItem} className="bg-ink px-5 py-3 font-medium text-white hover:bg-black">
            + Novo item
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-base">
        <Link href="/compras" className="text-ink underline-offset-4 hover:underline">Lista de compras ↗</Link>
        <Link href="/memorial" className="text-ink underline-offset-4 hover:underline">Memorial descritivo ↗</Link>
      </div>

      {obra.erro && (
        <p role="alert" className="flex justify-between gap-3 rounded-xl bg-red-50 p-4 text-red-800">
          {obra.erro}
          <button onClick={() => obra.setErro(null)} className="underline">ok</button>
        </p>
      )}

      {obra.carregando ? (
        <p className="text-ink/70">Carregando sua obra…</p>
      ) : (
        <>
          {aba === "painel" && <Painel obra={obra} abrir={setAberto} />}
          {aba === "itens" && <Tabela obra={obra} abrir={setAberto} />}
          {aba === "kanban" && <Kanban obra={obra} abrir={setAberto} />}
        </>
      )}
      <div hidden={aba !== "assistente"}>
        <Assistente
          aoMudar={obra.recarregar}
          destacarAnexo={comeco === "documento"}
          pedidoInicial={comeco === "conversa" ? "Quero começar a cadastrar minha obra. Me ajude, uma pergunta de cada vez." : null}
        />
      </div>

      <footer className="pt-4">
        <Sugestao />
      </footer>

      {aberto && <ItemDetalhe obra={obra} id={aberto} fechar={() => setAberto(null)} />}
    </div>
  );
}

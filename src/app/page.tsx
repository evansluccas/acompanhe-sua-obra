import { Suspense } from "react";
import { io } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import Link from "next/link";
import { ehAdmin } from "@/lib/convites";
import { sair } from "./actions";
import Assistente from "./assistente";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function Inicio() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 p-6">
      <Suspense fallback={<p className="text-stone-600">Carregando…</p>}>
        <Painel />
      </Suspense>
      <Assistente />
    </main>
  );
}

async function Painel() {
  await io(); // dados por pessoa: sempre na hora do pedido, nunca no HTML estático
  const supabase = await criarClienteServidor();
  const { data: claims } = await supabase.auth.getClaims();
  const [{ data: perfil }, { data: itens }, { data: pagamentos }] = await Promise.all([
    supabase.from("profiles").select("nome").maybeSingle(),
    supabase.from("items").select("quantidade, preco_unitario, status"),
    supabase.from("payments").select("valor, realizado"),
  ]);

  const souAdmin = await ehAdmin(claims?.claims?.sub);
  const total = (itens ?? []).reduce((s, i) => s + Number(i.quantidade) * Number(i.preco_unitario), 0);
  const pago = (pagamentos ?? []).filter((p) => p.realizado).reduce((s, p) => s + Number(p.valor), 0);

  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Acompanhe sua obra</h1>
          <p className="text-stone-600">
            Olá{perfil?.nome ? `, ${perfil.nome}` : ""}!
          </p>
        </div>
        <div className="flex items-center gap-3">
          {souAdmin && (
            <Link href="/admin" className="underline">
              Administração
            </Link>
          )}
          <form action={sair}>
            <button className="rounded-xl border border-stone-300 px-4 py-2">Sair</button>
          </form>
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          ["Custo previsto", brl(total)],
          ["Já pago", brl(pago)],
          ["Falta pagar", brl(Math.max(total - pago, 0))],
        ].map(([rotulo, valor]) => (
          <div key={rotulo} className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-stone-600">{rotulo}</p>
            <p className="text-2xl font-semibold">{valor}</p>
          </div>
        ))}
      </section>

      <p className="rounded-2xl bg-amber-50 p-5 text-amber-900">
        Em construção: a planilha de itens, os pagamentos e o envio de documentos chegam nas próximas etapas.
        {(itens ?? []).length === 0 && " Você ainda não tem itens cadastrados."}
      </p>
    </>
  );
}

import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { ehAdmin } from "@/lib/convites";
import { sair } from "./actions";
import App from "./obra/App";

export default function Inicio() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 p-4 sm:p-6">
      <Suspense fallback={<h1 className="text-2xl font-semibold">Acompanhe sua obra</h1>}>
        <Cabecalho />
      </Suspense>
      <App />
    </main>
  );
}

async function Cabecalho() {
  await io(); // dados por pessoa: sempre na hora do pedido, nunca no HTML estático
  const supabase = await criarClienteServidor();
  const { data: claims } = await supabase.auth.getClaims();
  const [{ data: perfil }, souAdmin] = await Promise.all([
    supabase.from("profiles").select("nome").maybeSingle(),
    ehAdmin(claims?.claims?.sub),
  ]);

  return (
    <header className="flex items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Acompanhe sua obra</h1>
        <p className="text-stone-600">Olá{perfil?.nome ? `, ${perfil.nome}` : ""}!</p>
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
  );
}

import { Suspense } from "react";
import { buscarConvite } from "@/lib/convites";
import { FormCriarPin, FormEntrar } from "./formularios";

export default function PaginaConvite({ params }: PageProps<"/c/[token]">) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6">
        <h1 className="text-center text-3xl font-semibold">Acompanhe sua obra</h1>
        <Suspense fallback={<p className="text-center text-stone-600">Carregando…</p>}>
          <Conteudo params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function Conteudo({ params }: { params: PageProps<"/c/[token]">["params"] }) {
  const { token } = await params;
  const convite = await buscarConvite(token);

  if (!convite) {
    return (
      <p className="rounded-xl bg-amber-50 p-4 text-center text-amber-900">
        Este link não vale mais. Peça um link novo a quem convidou você.
      </p>
    );
  }
  if (!convite.pin_hash) {
    return (
      <>
        <p className="text-center text-stone-600">
          Bem-vindo! Para começar, confirme seu nome e celular e crie um PIN de 4 números.
        </p>
        <FormCriarPin segredo={token} nome={convite.nome} celular={convite.celular} />
      </>
    );
  }
  return (
    <>
      <p className="text-center text-stone-600">
        Olá{convite.nome ? `, ${convite.nome}` : ""}! Digite seu PIN para entrar.
      </p>
      <FormEntrar segredo={token} />
    </>
  );
}

import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { criarClienteAdmin, criarClienteServidor } from "@/lib/supabase/server";
import { ehAdmin } from "@/lib/convites";
import { AcoesConvite, ConviteGrupo, NovoConvite } from "./componentes";

export default function Admin() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Administração</h1>
        <Link href="/" className="underline">Voltar</Link>
      </header>
      <Suspense fallback={<p className="text-stone-600">Carregando…</p>}>
        <Conteudo />
      </Suspense>
    </main>
  );
}

function situacao(c: { pin_hash: string | null; bloqueado_ate: string | null; tentativas_erradas: number }) {
  if (c.bloqueado_ate && new Date(c.bloqueado_ate) > new Date())
    return c.tentativas_erradas >= 10 ? "Bloqueado" : "Em pausa (15 min)";
  return c.pin_hash ? "Ativo" : "Aguardando primeiro acesso";
}

async function Conteudo() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  if (!(await ehAdmin(data?.claims?.sub))) redirect("/");

  // Só dados de cadastro e de uso da IA. Os gastos de cada morador não aparecem aqui.
  const admin = criarClienteAdmin();
  const inicioDoMes = new Date();
  inicioDoMes.setDate(1);
  inicioDoMes.setHours(0, 0, 0, 0);
  const [{ data: convites }, { data: uso }] = await Promise.all([
    admin
      .from("convites")
      .select("id, nome, apartamento, celular, user_id, pin_hash, tentativas_erradas, bloqueado_ate, usado_em")
      .order("criado_em", { ascending: false }),
    admin.from("ai_usage").select("user_id").gte("criado_em", inicioDoMes.toISOString()),
  ]);
  const { data: sugestoes } = await admin
    .from("sugestoes")
    .select("id, user_id, texto, origem, criado_em")
    .order("criado_em", { ascending: false })
    .limit(100);
  const nomeDe = new Map((convites ?? []).filter((c) => c.user_id).map((c) => [c.user_id as string, c.nome ?? "Sem nome"]));
  const mensagensNoMes = new Map<string, number>();
  for (const u of uso ?? []) mensagensNoMes.set(u.user_id, (mensagensNoMes.get(u.user_id) ?? 0) + 1);

  return (
    <>
      <ConviteGrupo />
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Sugestões e problemas ({(sugestoes ?? []).length})</h2>
        {(sugestoes ?? []).length === 0 && <p className="text-stone-600">Nenhuma ainda.</p>}
        {(sugestoes ?? []).map((s) => (
          <div key={s.id} className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="whitespace-pre-wrap">{s.texto}</p>
            <p className="mt-1 text-base text-stone-500">
              {nomeDe.get(s.user_id) ?? "Morador"} · {new Date(s.criado_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
              {s.origem === "assistente" ? " · pelo assistente" : ""}
            </p>
          </div>
        ))}
      </section>
      <NovoConvite />
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Moradores ({(convites ?? []).length})</h2>
        {(convites ?? []).map((c) => (
          <div key={c.id} className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-semibold">
                {c.nome ?? "Sem nome"}
                {c.apartamento && <span className="font-normal text-stone-600"> · {c.apartamento}</span>}
                {c.celular && (
                  <span className="font-normal text-stone-600">
                    {" "}· ({c.celular.slice(2, 4)}) …{c.celular.slice(-4)}
                  </span>
                )}
              </p>
              <p className="text-base text-stone-600">
                {situacao(c)} · {c.user_id ? mensagensNoMes.get(c.user_id) ?? 0 : 0} mensagens à IA no mês
              </p>
            </div>
            <AcoesConvite id={c.id} />
          </div>
        ))}
      </section>
    </>
  );
}

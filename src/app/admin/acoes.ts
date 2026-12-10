"use server";

import { revalidatePath } from "next/cache";
import { criarClienteAdmin, criarClienteServidor } from "@/lib/supabase/server";
import { ehAdmin, enderecoDoSite, gerarSegredo, hashDoSegredo } from "@/lib/convites";

export type EstadoLink = { erro?: string; link?: string; nome?: string };

async function exigirAdmin() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  if (!(await ehAdmin(data?.claims?.sub))) throw new Error("acesso negado");
}

export async function criarConvite(_: EstadoLink, form: FormData): Promise<EstadoLink> {
  await exigirAdmin();
  const nome = String(form.get("nome") ?? "").trim().slice(0, 80);
  const apartamento = String(form.get("apartamento") ?? "").trim().slice(0, 40);
  if (!nome) return { erro: "Escreva o nome da pessoa." };
  const segredo = gerarSegredo();
  const { error } = await criarClienteAdmin()
    .from("convites")
    .insert({ token_hash: hashDoSegredo(segredo), nome, apartamento: apartamento || null });
  if (error) return { erro: "Não conseguimos criar o convite. Tente de novo." };
  revalidatePath("/admin");
  return { link: `${await enderecoDoSite()}/c/${segredo}`, nome };
}

/** Gera um link novo para o mesmo convite. O link antigo para de funcionar; dados e PIN continuam. */
export async function novoLink(conviteId: string, _: EstadoLink): Promise<EstadoLink> {
  await exigirAdmin();
  const segredo = gerarSegredo();
  const { data, error } = await criarClienteAdmin()
    .from("convites")
    .update({ token_hash: hashDoSegredo(segredo) })
    .eq("id", conviteId)
    .select("nome")
    .single();
  if (error) return { erro: "Não conseguimos gerar o link." };
  return { link: `${await enderecoDoSite()}/c/${segredo}`, nome: data.nome ?? undefined };
}

/** Apaga o PIN e libera tentativas. No próximo acesso a pessoa cria um PIN novo; os dados continuam. */
export async function redefinirPin(conviteId: string) {
  await exigirAdmin();
  await criarClienteAdmin()
    .from("convites")
    .update({ pin_hash: null, tentativas_erradas: 0, bloqueado_ate: null })
    .eq("id", conviteId);
  revalidatePath("/admin");
}

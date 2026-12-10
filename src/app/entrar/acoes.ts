"use server";

import { redirect } from "next/navigation";
import { criarClienteAdmin } from "@/lib/supabase/server";
import {
  buscarPorCelular,
  conferirPin,
  criarUsuario,
  entrarComo,
  gerarSegredo,
  hashDoPin,
  hashDoSegredo,
  normalizarCelular,
  pinValido,
} from "@/lib/convites";

export type Estado = { erro?: string };

export async function criarConta(_: Estado, form: FormData): Promise<Estado> {
  const nome = String(form.get("nome") ?? "").trim().slice(0, 80);
  const apartamento = String(form.get("apartamento") ?? "").trim().slice(0, 40);
  const celular = normalizarCelular(String(form.get("celular") ?? ""));
  const pin = String(form.get("pin") ?? "");
  if (!nome) return { erro: "Escreva o seu nome." };
  if (!celular) return { erro: "Confira o celular: DDD e número, por exemplo (11) 98765-4321." };
  if (!pinValido(pin)) return { erro: "O PIN precisa ter 4 números." };
  if (pin !== String(form.get("confirmacao") ?? "")) {
    return { erro: "Os dois PINs não são iguais. Digite de novo." };
  }

  const admin = criarClienteAdmin();
  const { data: acesso, error } = await admin
    .from("convites")
    .insert({
      token_hash: hashDoSegredo(gerarSegredo()),
      celular,
      nome,
      apartamento: apartamento || null,
      pin_hash: await hashDoPin(pin),
      usado_em: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error) {
    return error.code === "23505"
      ? { erro: "Este celular já tem acesso. Toque em “Já tenho acesso” e digite seu PIN." }
      : { erro: "Não conseguimos criar seu acesso. Tente de novo." };
  }

  const userId = await criarUsuario(acesso.id, nome);
  if (!userId) {
    await admin.from("convites").delete().eq("id", acesso.id);
    return { erro: "Não conseguimos criar seu acesso. Tente de novo." };
  }
  await admin.from("convites").update({ user_id: userId }).eq("id", acesso.id);
  await admin.from("profiles").upsert({ id: userId, nome, apartamento: apartamento || null });

  await entrarComo(userId);
  redirect("/");
}

export async function entrar(_: Estado, form: FormData): Promise<Estado> {
  const celular = normalizarCelular(String(form.get("celular") ?? ""));
  if (!celular) return { erro: "Confira o celular: DDD e número, por exemplo (11) 98765-4321." };
  const acesso = await buscarPorCelular(celular);
  if (!acesso?.user_id) {
    return { erro: "Não achamos este celular. Se é sua primeira vez, toque em “Primeira vez”." };
  }
  const erro = await conferirPin(acesso, String(form.get("pin") ?? ""));
  if (erro) return { erro };
  await entrarComo(acesso.user_id);
  redirect("/");
}

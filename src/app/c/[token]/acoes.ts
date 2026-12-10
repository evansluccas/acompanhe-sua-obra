"use server";

import { redirect } from "next/navigation";
import { criarClienteAdmin } from "@/lib/supabase/server";
import {
  buscarConvite,
  conferirPin,
  criarUsuario,
  entrarComo,
  hashDoPin,
  pinValido,
} from "@/lib/convites";

export type Estado = { erro?: string };

export async function criarPin(segredo: string, _: Estado, form: FormData): Promise<Estado> {
  const nome = String(form.get("nome") ?? "").trim().slice(0, 80);
  const pin = String(form.get("pin") ?? "");
  const confirmacao = String(form.get("confirmacao") ?? "");
  if (!nome) return { erro: "Escreva o seu nome." };
  if (!pinValido(pin)) return { erro: "O PIN precisa ter 4 números." };
  if (pin !== confirmacao) return { erro: "Os dois PINs não são iguais. Digite de novo." };

  const convite = await buscarConvite(segredo);
  if (!convite) return { erro: "Este link não vale mais. Peça um novo ao administrador." };
  if (convite.pin_hash) return { erro: "Este link já tem um PIN. Recarregue a página." };

  const admin = criarClienteAdmin();
  let userId = convite.user_id;
  if (!userId) {
    userId = await criarUsuario(convite.id, nome);
    if (!userId) return { erro: "Não conseguimos criar seu acesso. Tente de novo." };
  }

  await admin.from("profiles").upsert({ id: userId, nome, apartamento: convite.apartamento });
  if (convite.admin) await admin.from("admins").upsert({ user_id: userId });
  const { error } = await admin
    .from("convites")
    .update({
      user_id: userId,
      nome,
      pin_hash: await hashDoPin(pin),
      tentativas_erradas: 0,
      bloqueado_ate: null,
      usado_em: new Date().toISOString(),
    })
    .eq("id", convite.id);
  if (error) return { erro: "Não conseguimos salvar seu PIN. Tente de novo." };

  await entrarComo(userId);
  redirect("/");
}

export async function entrarComPin(segredo: string, _: Estado, form: FormData): Promise<Estado> {
  const convite = await buscarConvite(segredo);
  if (!convite || !convite.pin_hash || !convite.user_id) {
    return { erro: "Este link não vale mais. Peça um novo ao administrador." };
  }
  const erro = await conferirPin(convite, String(form.get("pin") ?? ""));
  if (erro) return { erro };
  await entrarComo(convite.user_id);
  redirect("/");
}

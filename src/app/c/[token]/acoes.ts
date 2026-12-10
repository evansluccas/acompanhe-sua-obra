"use server";

import { redirect } from "next/navigation";
import { criarClienteAdmin } from "@/lib/supabase/server";
import {
  TENTATIVAS_ATE_BLOQUEIO,
  TENTATIVAS_ATE_PAUSA,
  buscarConvite,
  entrarComo,
  hashDoPin,
  pinConfere,
} from "@/lib/convites";

export type Estado = { erro?: string };

const pinValido = (pin: string) => /^\d{4}$/.test(pin);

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
    const { data, error } = await admin.auth.admin.createUser({
      email: `convite-${convite.id}@acompanhe-sua-obra.vercel.app`,
      email_confirm: true,
      user_metadata: { nome },
    });
    if (error || !data.user) return { erro: "Não conseguimos criar seu acesso. Tente de novo." };
    userId = data.user.id;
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
  const pin = String(form.get("pin") ?? "");
  const convite = await buscarConvite(segredo);
  if (!convite || !convite.pin_hash || !convite.user_id) {
    return { erro: "Este link não vale mais. Peça um novo ao administrador." };
  }
  if (convite.bloqueado_ate && new Date(convite.bloqueado_ate) > new Date()) {
    return convite.tentativas_erradas >= TENTATIVAS_ATE_BLOQUEIO
      ? { erro: "Acesso bloqueado por muitas tentativas. Peça ao administrador para liberar." }
      : { erro: "Muitas tentativas. Espere 15 minutos e tente de novo." };
  }

  const admin = criarClienteAdmin();
  if (!pinValido(pin) || !(await pinConfere(pin, convite.pin_hash))) {
    const tentativas = convite.tentativas_erradas + 1;
    const bloqueado_ate =
      tentativas >= TENTATIVAS_ATE_BLOQUEIO
        ? "9999-12-31T00:00:00Z"
        : tentativas % TENTATIVAS_ATE_PAUSA === 0
          ? new Date(Date.now() + 15 * 60 * 1000).toISOString()
          : null;
    await admin
      .from("convites")
      .update({ tentativas_erradas: tentativas, bloqueado_ate })
      .eq("id", convite.id);
    return { erro: "PIN incorreto. Confira e tente de novo." };
  }

  await admin
    .from("convites")
    .update({ tentativas_erradas: 0, bloqueado_ate: null })
    .eq("id", convite.id);
  await entrarComo(convite.user_id);
  redirect("/");
}

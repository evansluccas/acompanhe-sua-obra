// Entrada por link pessoal + PIN. Só roda no servidor.
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { headers } from "next/headers";
import { criarClienteAdmin, criarClienteServidor } from "@/lib/supabase/server";

const scrypt = promisify(scryptCb) as (s: string, salt: Buffer, len: number) => Promise<Buffer>;

export const TENTATIVAS_ATE_PAUSA = 5; // depois disso, 15 minutos de espera
export const TENTATIVAS_ATE_BLOQUEIO = 10; // depois disso, só o administrador libera

export type Convite = {
  id: string;
  nome: string | null;
  apartamento: string | null;
  admin: boolean;
  user_id: string | null;
  pin_hash: string | null;
  tentativas_erradas: number;
  bloqueado_ate: string | null;
  celular: string | null;
};

const COLUNAS = "id, nome, apartamento, admin, user_id, pin_hash, tentativas_erradas, bloqueado_ate, celular";

export function gerarSegredo() {
  return randomBytes(32).toString("base64url");
}

export function hashDoSegredo(segredo: string) {
  return createHash("sha256").update(segredo).digest("hex");
}

export async function hashDoPin(pin: string) {
  const salt = randomBytes(16);
  const h = await scrypt(pin, salt, 32);
  return `${salt.toString("hex")}:${h.toString("hex")}`;
}

export async function pinConfere(pin: string, guardado: string) {
  const [saltHex, hHex] = guardado.split(":");
  const h = await scrypt(pin, Buffer.from(saltHex, "hex"), 32);
  return timingSafeEqual(h, Buffer.from(hHex, "hex"));
}

export async function buscarConvite(segredo: string): Promise<Convite | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(segredo)) return null;
  const { data } = await criarClienteAdmin()
    .from("convites")
    .select(COLUNAS)
    .eq("token_hash", hashDoSegredo(segredo))
    .maybeSingle();
  return data;
}

export async function enderecoDoSite() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Abre a sessão do Supabase para a pessoa, gravando os cookies na resposta. */
export async function entrarComo(userId: string) {
  const admin = criarClienteAdmin();
  const { data: usuario, error: e1 } = await admin.auth.admin.getUserById(userId);
  if (e1 || !usuario.user?.email) throw new Error("usuário do convite não encontrado");
  const { data: link, error: e2 } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: usuario.user.email,
  });
  if (e2) throw e2;
  const supabase = await criarClienteServidor();
  const { error: e3 } = await supabase.auth.verifyOtp({
    type: "magiclink",
    token_hash: link.properties.hashed_token,
  });
  if (e3) throw e3;
}

export async function ehAdmin(userId: string | undefined) {
  if (!userId) return false;
  const { data } = await criarClienteAdmin()
    .from("admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

/** Aceita (11) 98765-4321, 11987654321, +55 11 9..., e devolve só os dígitos com 55 na frente. */
export function normalizarCelular(texto: string): string | null {
  let d = texto.replace(/\D/g, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  if (d.length !== 11 && d.length !== 10) return null;
  return `55${d}`;
}

export async function buscarPorCelular(celular: string): Promise<Convite | null> {
  const { data } = await criarClienteAdmin()
    .from("convites")
    .select(COLUNAS)
    .eq("celular", celular)
    .maybeSingle();
  return data;
}

export const pinValido = (pin: string) => /^\d{4}$/.test(pin);

/** Confere o PIN com pausa e bloqueio. Devolve a mensagem de erro, ou null se estiver certo. */
export async function conferirPin(convite: Convite, pin: string): Promise<string | null> {
  if (!convite.pin_hash) return "Seu PIN foi apagado. Peça ao administrador um link para criar um novo.";
  if (convite.bloqueado_ate && new Date(convite.bloqueado_ate) > new Date()) {
    return convite.tentativas_erradas >= TENTATIVAS_ATE_BLOQUEIO
      ? "Acesso bloqueado por muitas tentativas. Peça ao administrador para liberar."
      : "Muitas tentativas. Espere 15 minutos e tente de novo.";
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
    await admin.from("convites").update({ tentativas_erradas: tentativas, bloqueado_ate }).eq("id", convite.id);
    return "PIN incorreto. Confira e tente de novo.";
  }
  await admin.from("convites").update({ tentativas_erradas: 0, bloqueado_ate: null }).eq("id", convite.id);
  return null;
}

/** Cria o usuário do Supabase para um acesso (convite ou cadastro aberto). */
export async function criarUsuario(conviteId: string, nome: string) {
  const { data, error } = await criarClienteAdmin().auth.admin.createUser({
    email: `convite-${conviteId}@acompanhe-sua-obra.vercel.app`,
    email_confirm: true,
    user_metadata: { nome },
  });
  if (error || !data.user) return null;
  return data.user.id;
}

// Cria um convite pelo terminal (útil para o primeiro administrador).
// Uso: node --env-file=.env.local scripts/convite.mjs "Nome" "Apto" [--admin] [--site https://...]
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const admin = args.includes("--admin");
const iSite = args.indexOf("--site");
const site = iSite >= 0 ? args[iSite + 1] : "https://acompanhe-sua-obra.vercel.app";
const [nome, apartamento] = args.filter((a, i) => !a.startsWith("--") && (iSite < 0 || i !== iSite + 1));
if (!nome) {
  console.error('Uso: node --env-file=.env.local scripts/convite.mjs "Nome" "Apto" [--admin]');
  process.exit(1);
}

const segredo = randomBytes(32).toString("base64url");
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});
const { error } = await supabase.from("convites").insert({
  token_hash: createHash("sha256").update(segredo).digest("hex"),
  nome,
  apartamento: apartamento ?? null,
  admin,
});
if (error) throw error;
console.log(`${site}/c/${segredo}`);

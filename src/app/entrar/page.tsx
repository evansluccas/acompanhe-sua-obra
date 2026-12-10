"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { criarClienteNavegador } from "@/lib/supabase/client";

/** Converte o que a pessoa digitou (com ou sem DDD 55, espaços, traços) para +55DDNNNNNNNNN. */
function normalizarCelular(texto: string): string | null {
  let d = texto.replace(/\D/g, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  if (d.length !== 11 && d.length !== 10) return null;
  return `+55${d}`;
}

export default function Entrar() {
  const router = useRouter();
  const supabase = criarClienteNavegador();
  const [etapa, setEtapa] = useState<"celular" | "codigo">("celular");
  const [celular, setCelular] = useState("");
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function enviarCodigo(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    const phone = normalizarCelular(celular);
    if (!phone) {
      setErro("Confira o número: DDD e celular, por exemplo (11) 98765-4321.");
      return;
    }
    setCarregando(true);
    const { error } = await supabase.auth.signInWithOtp({ phone });
    setCarregando(false);
    if (error) {
      setErro("Não conseguimos enviar o código agora. Tente de novo em alguns minutos.");
      return;
    }
    setEtapa("codigo");
  }

  async function confirmarCodigo(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setCarregando(true);
    const { error } = await supabase.auth.verifyOtp({
      phone: normalizarCelular(celular)!,
      token: codigo.trim(),
      type: "sms",
    });
    setCarregando(false);
    if (error) {
      setErro("Código incorreto ou vencido. Confira a mensagem ou peça um novo.");
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6">
        <header className="space-y-2 text-center">
          <h1 className="text-3xl font-semibold">Acompanhe sua obra</h1>
          <p className="text-stone-600">
            {etapa === "celular"
              ? "Entre com o número do seu celular. Vamos mandar um código por SMS."
              : `Digite o código de 6 números que enviamos para ${celular}.`}
          </p>
        </header>

        {etapa === "celular" ? (
          <form onSubmit={enviarCodigo} className="space-y-4">
            <label className="block space-y-2">
              <span className="font-medium">Celular com DDD</span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="(11) 98765-4321"
                value={celular}
                onChange={(e) => setCelular(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-white px-4 py-4 text-xl"
                required
              />
            </label>
            <button
              disabled={carregando}
              className="w-full rounded-xl bg-emerald-700 py-4 text-xl font-semibold text-white disabled:opacity-60"
            >
              {carregando ? "Enviando…" : "Receber código"}
            </button>
          </form>
        ) : (
          <form onSubmit={confirmarCodigo} className="space-y-4">
            <label className="block space-y-2">
              <span className="font-medium">Código</span>
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
                className="w-full rounded-xl border border-stone-300 bg-white px-4 py-4 text-center text-3xl tracking-[0.4em]"
                required
              />
            </label>
            <button
              disabled={carregando || codigo.length !== 6}
              className="w-full rounded-xl bg-emerald-700 py-4 text-xl font-semibold text-white disabled:opacity-60"
            >
              {carregando ? "Conferindo…" : "Entrar"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEtapa("celular");
                setCodigo("");
              }}
              className="w-full py-2 text-stone-600 underline"
            >
              Trocar número ou pedir novo código
            </button>
          </form>
        )}

        {erro && (
          <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
            {erro}
          </p>
        )}
      </div>
    </main>
  );
}

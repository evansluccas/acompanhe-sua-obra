"use client";

import { useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";

/** Canal do piloto: a pessoa conta um problema ou uma ideia, e a administração lê. */
export default function Sugestao() {
  const supabase = useMemo(() => criarClienteNavegador(), []);
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [estado, setEstado] = useState<"livre" | "enviando" | "ok" | "erro">("livre");

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    setEstado("enviando");
    const { error } = await supabase.from("sugestoes").insert({ texto: texto.trim().slice(0, 2000) });
    setEstado(error ? "erro" : "ok");
    if (!error) setTexto("");
  }

  if (!aberto) {
    return (
      <button onClick={() => { setAberto(true); setEstado("livre"); }} className="text-base text-stone-600 underline">
        💡 Achou um problema ou tem uma ideia? Conte para nós
      </button>
    );
  }
  return (
    <form onSubmit={enviar} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
      <label className="block space-y-2">
        <span className="font-semibold">O que podemos melhorar?</span>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Ex.: não achei onde registrar um pagamento parcelado"
          className="w-full rounded-xl border border-stone-300 px-4 py-3"
        />
      </label>
      {estado === "ok" && <p className="rounded-xl bg-emerald-50 p-3 text-emerald-900">Recebemos. Obrigado!</p>}
      {estado === "erro" && <p className="rounded-xl bg-red-50 p-3 text-red-800">Não conseguimos enviar. Tente de novo.</p>}
      <div className="flex gap-2">
        <button disabled={estado === "enviando" || !texto.trim()} className="rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white disabled:opacity-60">
          Enviar
        </button>
        <button type="button" onClick={() => setAberto(false)} className="rounded-xl border border-stone-300 px-5 py-3">
          Fechar
        </button>
      </div>
    </form>
  );
}

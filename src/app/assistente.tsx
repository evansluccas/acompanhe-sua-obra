"use client";

import { useEffect, useRef, useState } from "react";

type Anexo = { tipo: "imagem" | "pdf"; media_type: string; dados: string; nome: string };
type Mensagem = { role: "user" | "assistant"; content: string; acoes?: string[]; buscas?: string[]; anexos?: Anexo[] };

const SUGESTOES = [
  "Quanto já paguei e quanto falta?",
  "Confira minha planilha e veja se tem algo errado",
  "Quais pagamentos vencem este mês?",
];
const MAX_ANEXOS = 4;
const MAX_BYTES_PDF = 3 * 1024 * 1024;
const MAX_BASE64_TOTAL = 4 * 1024 * 1024; // o servidor aceita até ~4,5 MB por pedido

/** Texto que volta para o modelo: inclui o que foi mudado; anexos só vão na mensagem nova. */
function paraHistorico(m: Mensagem, ultima: boolean) {
  let content = m.content;
  if (m.acoes?.length) content += `\n\n[registro automático: ${m.acoes.join("; ")}]`;
  if (m.anexos?.length && !ultima) content += `\n\n[arquivos enviados antes: ${m.anexos.map((a) => a.nome).join(", ")}]`;
  return { role: m.role, content, ...(ultima && m.anexos?.length ? { anexos: m.anexos } : {}) };
}

const paraBase64 = (buf: ArrayBuffer) => {
  let s = "";
  const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Reduz a foto (celular tira fotos de 4–12 MB) para no máximo 1600 px, em JPEG. */
async function reduzirImagem(arquivo: File): Promise<string> {
  const bmp = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
}

type Reconhecedor = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
const criarReconhecedor = (): Reconhecedor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, new () => Reconhecedor>;
  const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return SR ? new SR() : null;
};

export default function Assistente({
  aoMudar,
  pedidoInicial,
  destacarAnexo,
}: {
  aoMudar?: () => void;
  pedidoInicial?: string | null;
  destacarAnexo?: boolean;
}) {
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [texto, setTexto] = useState("");
  const [anexos, setAnexos] = useState<Anexo[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [respondendo, setRespondendo] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [falando, setFalando] = useState<number | null>(null);
  const [temVoz, setTemVoz] = useState({ ditar: false, ouvir: false });
  const fim = useRef<HTMLDivElement>(null);
  const seletor = useRef<HTMLInputElement>(null);
  const reconhecedor = useRef<Reconhecedor | null>(null);
  const jaPediu = useRef(false);

  useEffect(() => {
    const t = setTimeout(() =>
      setTemVoz({ ditar: criarReconhecedor() !== null, ouvir: "speechSynthesis" in window }),
    );
    return () => {
      clearTimeout(t);
      reconhecedor.current?.stop();
      if ("speechSynthesis" in window) speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => {
    fim.current?.scrollIntoView({ block: "nearest" });
  }, [mensagens]);

  async function anexar(lista: FileList | null) {
    setAviso(null);
    if (!lista) return;
    const novos: Anexo[] = [];
    let extraTexto = "";
    for (const arq of Array.from(lista)) {
      if (anexos.length + novos.length >= MAX_ANEXOS) {
        setAviso(`Mande no máximo ${MAX_ANEXOS} arquivos por vez.`);
        break;
      }
      try {
        if (arq.type.startsWith("image/")) {
          novos.push({ tipo: "imagem", media_type: "image/jpeg", dados: await reduzirImagem(arq), nome: arq.name || "foto" });
        } else if (arq.type === "application/pdf") {
          if (arq.size > MAX_BYTES_PDF) {
            setAviso(`O PDF "${arq.name}" é grande demais (máximo 3 MB). Tente mandar fotos das páginas.`);
            continue;
          }
          novos.push({ tipo: "pdf", media_type: "application/pdf", dados: paraBase64(await arq.arrayBuffer()), nome: arq.name });
        } else if (/\.(csv|txt)$/i.test(arq.name) || arq.type.startsWith("text/")) {
          extraTexto += `\n\nConteúdo do arquivo ${arq.name}:\n${(await arq.text()).slice(0, 20000)}`;
        } else {
          setAviso(
            `Não consigo ler "${arq.name}". Mande foto, PDF ou CSV. Planilha do Excel: salve como PDF ou CSV, ou copie e cole aqui.`,
          );
        }
      } catch {
        setAviso(`Não consegui abrir "${arq.name}".`);
      }
    }
    const total = [...anexos, ...novos].reduce((s, a) => s + a.dados.length, 0);
    if (total > MAX_BASE64_TOTAL) {
      setAviso("Os arquivos juntos ficaram grandes demais. Mande menos de cada vez.");
      return;
    }
    setAnexos((xs) => [...xs, ...novos]);
    if (extraTexto) setTexto((t) => (t + extraTexto).trim());
    if (seletor.current) seletor.current.value = "";
  }

  function ditar() {
    if (ouvindo) return reconhecedor.current?.stop();
    const r = criarReconhecedor();
    if (!r) return;
    reconhecedor.current = r;
    r.lang = "pt-BR";
    r.continuous = true;
    r.interimResults = true;
    const base = texto ? texto.trimEnd() + " " : "";
    let finais = "";
    r.onresult = (e) => {
      let provisorio = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finais += res[0].transcript;
        else provisorio += res[0].transcript;
      }
      setTexto(base + finais + provisorio);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed") setAviso("Para falar, permita o uso do microfone no navegador.");
    };
    r.onend = () => setOuvindo(false);
    r.start();
    setOuvindo(true);
  }

  function ouvir(i: number, conteudo: string) {
    speechSynthesis.cancel();
    if (falando === i) return setFalando(null);
    const fala = new SpeechSynthesisUtterance(conteudo.replace(/R\$ ?/g, "").replace(/^- /gm, ""));
    fala.lang = "pt-BR";
    fala.rate = 0.95;
    const voz = speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").startsWith("pt-BR"));
    if (voz) fala.voice = voz;
    fala.onend = () => setFalando(null);
    setFalando(i);
    speechSynthesis.speak(fala);
  }

  async function enviar(pergunta: string) {
    pergunta = pergunta.trim();
    if ((!pergunta && anexos.length === 0) || respondendo) return;
    reconhecedor.current?.stop();
    const minha: Mensagem = {
      role: "user",
      content: pergunta || "Leia o que eu mandei e me diga o que encontrou.",
      ...(anexos.length ? { anexos } : {}),
    };
    const historico: Mensagem[] = [...mensagens, minha];
    let resposta: Mensagem = { role: "assistant", content: "", acoes: [] };
    const mostrar = () => setMensagens([...historico, resposta]);
    mostrar();
    setTexto("");
    setAnexos([]);
    setAviso(null);
    setRespondendo(true);

    try {
      const r = await fetch("/api/assistente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensagens: historico.map((m, i) => paraHistorico(m, i === historico.length - 1)) }),
      });
      if (!r.ok || !r.body) {
        const { erro } = await r.json().catch(() => ({
          erro: r.status === 413 ? "Os arquivos ficaram grandes demais. Mande menos de cada vez." : "Tente de novo.",
        }));
        resposta = { ...resposta, content: erro };
        return mostrar();
      }
      const leitor = r.body.getReader();
      const decoder = new TextDecoder();
      let resto = "";
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) break;
        resto += decoder.decode(value, { stream: true });
        const linhas = resto.split("\n");
        resto = linhas.pop() ?? "";
        for (const linha of linhas) {
          if (!linha) continue;
          const ev = JSON.parse(linha) as { texto?: string; acao?: string; busca?: string; mudou?: boolean };
          if (ev.texto) resposta = { ...resposta, content: resposta.content + ev.texto };
          if (ev.acao) resposta = { ...resposta, acoes: [...(resposta.acoes ?? []), ev.acao] };
          if (ev.busca) resposta = { ...resposta, buscas: [...(resposta.buscas ?? []), ev.busca] };
          if (ev.mudou) aoMudar?.();
        }
        mostrar();
      }
    } catch {
      resposta = { ...resposta, content: resposta.content + "\n\nSem conexão. Confira a internet e tente de novo." };
      mostrar();
    } finally {
      setRespondendo(false);
    }
  }

  useEffect(() => {
    if (!pedidoInicial || jaPediu.current) return;
    jaPediu.current = true;
    const t = setTimeout(() => enviar(pedidoInicial));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidoInicial]);

  const botao = "rounded-xl border border-stone-300 px-4 py-3 font-semibold text-stone-700";

  return (
    <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-xl font-semibold">Assistente</h2>
      <div className="space-y-3">
        {mensagens.length === 0 && (
          <div className="space-y-3 text-stone-600">
            {destacarAnexo ? (
              <p className="rounded-xl bg-emerald-50 p-4 text-lg text-emerald-900">
                Toque em <b>📎 Foto ou arquivo</b>, aqui embaixo, e escolha a foto do orçamento, da nota ou o PDF.
                Eu leio e mostro o que encontrei antes de cadastrar.
              </p>
            ) : (
              <p>
                Converse como se fosse com uma pessoa: escreva, fale pelo microfone ou mande a foto de um
                orçamento ou nota. Eu consulto e atualizo sua obra, registro pagamentos e confiro se está tudo
                certo.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {SUGESTOES.map((s) => (
                <button key={s} onClick={() => enviar(s)} className="rounded-full border border-emerald-700 px-4 py-2 text-left text-emerald-800">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {mensagens.map((m, i) => (
          <div key={i} className={m.role === "user" ? "ml-8" : "mr-8"}>
            {m.anexos && m.anexos.length > 0 && (
              <div className="mb-2 flex flex-wrap justify-end gap-2">
                {m.anexos.map((a, k) =>
                  a.tipo === "imagem" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={k} src={`data:${a.media_type};base64,${a.dados}`} alt={a.nome} className="h-24 rounded-xl object-cover" />
                  ) : (
                    <span key={k} className="rounded-xl bg-stone-100 px-3 py-2">📄 {a.nome}</span>
                  ),
                )}
              </div>
            )}
            <p className={`whitespace-pre-wrap rounded-2xl p-4 ${m.role === "user" ? "bg-emerald-50" : "bg-stone-100"}`}>
              {m.content || (m.acoes?.length ? "" : m.buscas?.length ? "Pesquisando…" : "…")}
            </p>
            {m.buscas && m.buscas.length > 0 && (
              <p className="mt-2 text-base text-stone-500">🔎 {m.buscas.join(" · ")}</p>
            )}
            {m.acoes && m.acoes.length > 0 && (
              <ul className="mt-2 space-y-1">
                {m.acoes.map((a, k) => (
                  <li key={k} className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-base text-emerald-900">
                    ✓ {a}
                  </li>
                ))}
              </ul>
            )}
            {m.role === "assistant" && m.content && temVoz.ouvir && !(respondendo && i === mensagens.length - 1) && (
              <button onClick={() => ouvir(i, m.content)} className="mt-1 px-2 py-1 text-base text-emerald-800 underline">
                {falando === i ? "⏹ Parar" : "🔊 Ouvir"}
              </button>
            )}
          </div>
        ))}
        <div ref={fim} />
      </div>

      {anexos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {anexos.map((a, k) => (
            <span key={k} className="flex items-center gap-2 rounded-xl bg-stone-100 px-3 py-2">
              {a.tipo === "imagem" ? "🖼️" : "📄"} {a.nome}
              <button aria-label={`Tirar ${a.nome}`} onClick={() => setAnexos((xs) => xs.filter((_, j) => j !== k))} className="px-1 text-stone-500">
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      {aviso && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-amber-900">{aviso}</p>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar(texto);
        }}
        className="space-y-2"
      >
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && texto.length < 200 && !texto.includes("\n")) {
              e.preventDefault();
              enviar(texto);
            }
          }}
          rows={texto.includes("\n") || texto.length > 60 ? 5 : 2}
          placeholder={ouvindo ? "Pode falar…" : "Escreva, fale ou cole aqui"}
          aria-label="Mensagem para o assistente"
          className="w-full resize-none rounded-xl border border-stone-300 px-4 py-3"
        />
        <div className="flex flex-wrap gap-2">
          <input
            ref={seletor}
            type="file"
            accept="image/*,application/pdf,.csv,.txt"
            multiple
            hidden
            onChange={(e) => anexar(e.target.files)}
          />
          <button
            type="button"
            onClick={() => seletor.current?.click()}
            className={`${botao} ${destacarAnexo && mensagens.length === 0 ? "border-emerald-700 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-600" : ""}`}
          >
            📎 Foto ou arquivo
          </button>
          {temVoz.ditar && (
            <button
              type="button"
              onClick={ditar}
              aria-pressed={ouvindo}
              className={`${botao} ${ouvindo ? "border-red-600 bg-red-50 text-red-800" : ""}`}
            >
              {ouvindo ? "⏹ Parar de ouvir" : "🎤 Falar"}
            </button>
          )}
          <button
            disabled={respondendo || (!texto.trim() && anexos.length === 0)}
            className="ml-auto rounded-xl bg-emerald-700 px-6 py-3 font-semibold text-white disabled:opacity-60"
          >
            {respondendo ? "…" : "Enviar"}
          </button>
        </div>
      </form>
    </section>
  );
}

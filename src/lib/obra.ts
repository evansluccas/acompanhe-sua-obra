// Tipos, constantes e cálculos da planilha da obra (portados da plataforma original).

export type Status = "nao_fechado" | "fechado" | "pago";
export type Metodo =
  | "cartao_credito"
  | "cartao_debito"
  | "pix"
  | "dinheiro"
  | "boleto"
  | "transferencia"
  | "itau"
  | "nubank"
  | "outro_cartao";
export type Modo = "avista" | "entrada" | "parcelado" | "parcela";

export type Pagamento = {
  id: string;
  item_id: string;
  data: string | null; // AAAA-MM-DD; sem data = ainda não marcado
  valor: number;
  metodo: Metodo;
  modo: Modo;
  parcelas: number | null;
  realizado: boolean;
  observacao: string | null;
};

export type Item = {
  id: string;
  nome: string;
  especificacao: string | null;
  categoria: string | null;
  ambiente: string | null;
  fornecedor: string | null;
  quantidade: number;
  unidade: string | null;
  preco_unitario: number;
  status: Status;
  estimado: boolean;
  observacoes: string | null;
  ordem: number;
};

export const STATUS: Record<Status, { rotulo: string; cor: string; fundo: string }> = {
  nao_fechado: { rotulo: "Não fechado", cor: "text-ink/80", fundo: "bg-white ring-1 ring-inset ring-ink/25" },
  fechado: { rotulo: "Fechado, não pago", cor: "text-tijolo-escuro", fundo: "bg-tijolo-claro" },
  pago: { rotulo: "Pago", cor: "text-white", fundo: "bg-ink" },
};
export const ORDEM_STATUS: Status[] = ["nao_fechado", "fechado", "pago"];

export const METODOS: { valor: Metodo; rotulo: string }[] = [
  { valor: "pix", rotulo: "Pix" },
  { valor: "cartao_credito", rotulo: "Cartão de crédito" },
  { valor: "cartao_debito", rotulo: "Cartão de débito" },
  { valor: "dinheiro", rotulo: "Dinheiro" },
  { valor: "boleto", rotulo: "Boleto" },
  { valor: "transferencia", rotulo: "Transferência" },
];
export const rotuloMetodo = (m: Metodo) =>
  METODOS.find((x) => x.valor === m)?.rotulo ??
  ({ itau: "Cartão Itaú", nubank: "Cartão Nubank", outro_cartao: "Cartão" } as Record<string, string>)[m] ??
  m;

export const CATEGORIAS = [
  "Mão de obra",
  "Marcenaria",
  "Pisos e revestimentos",
  "Marmoraria",
  "Louças e metais",
  "Iluminação",
  "Elétrica",
  "Hidráulica",
  "Pintura",
  "Gesso e forro",
  "Vidros e box",
  "Ar-condicionado",
  "Cortinas e tecidos",
  "Portas e ferragens",
  "Materiais básicos",
  "Eletrodomésticos",
  "Serviços e outros",
];
export const AMBIENTES = ["Geral", "Sala", "Cozinha", "Quarto", "Suíte", "Banheiro", "Lavabo", "Área de serviço", "Varanda"];
export const UNIDADES = ["un", "m²", "m", "vb", "cx", "rolo", "lata", "kg"];

export const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
export const totalDo = (it: Item) => r2(Number(it.quantidade) * Number(it.preco_unitario));

export function pagoDo(it: Item, pags: Pagamento[]) {
  const feito = r2(pags.filter((p) => p.realizado).reduce((s, p) => s + Number(p.valor), 0));
  return it.status === "pago" ? Math.max(totalDo(it), feito) : feito;
}
export const faltaDo = (it: Item, pags: Pagamento[]) => Math.max(0, r2(totalDo(it) - pagoDo(it, pags)));
export const agendadoDo = (pags: Pagamento[]) =>
  r2(pags.filter((p) => !p.realizado).reduce((s, p) => s + Number(p.valor), 0));

const fBRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const brl = (v: number) => fBRL.format(v || 0);
export const brlCurto = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (a >= 1e4) return `R$ ${(v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return brl(v);
};
export const qtd = (n: number) => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/** Aceita "1.234,56", "1234.56", "R$ 1.234" etc. */
export function lerNumero(s: string | number): number {
  if (typeof s === "number") return s;
  let t = String(s ?? "").replace(/R\$|\s/g, "");
  if (!t) return 0;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
}

export const hojeISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const porData = (a: { data: string | null }, b: { data: string | null }) =>
  (a.data ?? "9999").localeCompare(b.data ?? "9999");
export const atrasado = (p: { data: string | null; realizado: boolean }) =>
  !p.realizado && p.data != null && p.data < hojeISO();
export const dataBR = (iso: string | null) => {
  if (!iso) return "Sem data";
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
};
/** Soma meses a uma data AAAA-MM-DD, mantendo o dia (ou o último dia do mês). */
export function somarMeses(iso: string, n: number) {
  const [a, m, d] = iso.split("-").map(Number);
  const alvo = new Date(a, m - 1 + n, 1);
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  alvo.setDate(Math.min(d, ultimo));
  return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, "0")}-${String(alvo.getDate()).padStart(2, "0")}`;
}

export const nItens = (n: number) => `${n} ${n === 1 ? "item" : "itens"}`;

export type TipoPagamento = "avista" | "entrada" | "parcelado";

/** Monta os pagamentos de um registro: um só, ou N parcelas mensais a partir de `data`. */
export function gerarPagamentos(a: {
  itemId: string;
  tipo: TipoPagamento;
  valor: number;
  data: string | null;
  metodo: Metodo;
  parcelas?: number;
  hoje: string;
  realizado?: boolean;
  observacao?: string | null;
}): Omit<Pagamento, "id">[] {
  if (a.tipo === "parcelado" && a.data) {
    const n = Math.max(2, Math.min(48, Math.round(a.parcelas ?? 2)));
    const parcela = r2(a.valor / n);
    return Array.from({ length: n }, (_, k) => {
      const d = somarMeses(a.data!, k);
      return {
        item_id: a.itemId,
        data: d,
        valor: k === n - 1 ? r2(a.valor - parcela * (n - 1)) : parcela,
        metodo: a.metodo,
        modo: "parcela" as const,
        parcelas: n,
        realizado: d <= a.hoje,
        observacao: `Parcela ${k + 1}/${n}`,
      };
    });
  }
  return [
    {
      item_id: a.itemId,
      data: a.data,
      valor: r2(a.valor),
      metodo: a.metodo,
      modo: a.tipo === "parcelado" ? "parcela" : a.tipo,
      parcelas: null,
      realizado: a.realizado ?? (a.data != null && a.data <= a.hoje),
      observacao: a.observacao ?? null,
    },
  ];
}

/** Depois de registrar pagamento: quem paga algo já fechou; quem quitou tudo está pago. */
export function statusAposPagamento(item: Item, pags: Pick<Pagamento, "valor" | "realizado">[]): Status | null {
  const total = totalDo(item);
  const pago = pags.filter((p) => p.realizado).reduce((s, p) => s + Number(p.valor), 0);
  if (total > 0 && pago >= total - 0.01) return item.status === "pago" ? null : "pago";
  return item.status === "nao_fechado" ? "fechado" : null;
}

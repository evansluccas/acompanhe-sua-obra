import Voltar from "../obra/Voltar";
import Compras from "./Compras";

export const metadata = { title: "Lista de compras · Acompanhe sua obra" };

export default function Pagina() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 space-y-5 p-4 sm:p-6">
      <Voltar />
      <Compras />
    </main>
  );
}

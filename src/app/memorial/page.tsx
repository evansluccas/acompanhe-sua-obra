import Voltar from "../obra/Voltar";
import Memorial from "./Memorial";

export const metadata = { title: "Memorial descritivo · Acompanhe sua obra" };

export default function Pagina() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 space-y-5 p-4 sm:p-6 print:max-w-none print:p-0">
      <Voltar />
      <Memorial />
    </main>
  );
}

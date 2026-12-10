import Formularios from "./formularios";

export default function Entrar() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6">
        <header className="space-y-2 text-center">
          <h1 className="text-3xl font-semibold">Acompanhe sua obra</h1>
          <p className="text-stone-600">Organize os gastos da sua reforma em um só lugar.</p>
        </header>
        <Formularios />
      </div>
    </main>
  );
}

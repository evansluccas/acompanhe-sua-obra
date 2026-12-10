export default function Entrar() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-4 text-center">
        <h1 className="text-3xl font-semibold">Acompanhe sua obra</h1>
        <p>Para entrar, abra o link pessoal que você recebeu e digite o seu PIN.</p>
        <p className="text-stone-600">
          Perdeu o link ou esqueceu o PIN? Fale com quem convidou você. Ele manda um link novo, e os
          seus dados continuam guardados.
        </p>
      </div>
    </main>
  );
}

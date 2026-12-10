import Link from "next/link";

export default function Voltar() {
  return (
    <Link href="/" className="inline-block rounded-xl border border-ink/25 px-4 py-2 print:hidden">
      ← Voltar
    </Link>
  );
}

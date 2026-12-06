import Link from "next/link";
import { BrandLogo } from "@/components/brand";

export function ValidateShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-slate-100 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link href="/" className="no-underline"><BrandLogo size="sm" /></Link>
          <Link href="/validar" className="text-sm">Nova consulta</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10">{children}</main>
    </div>
  );
}

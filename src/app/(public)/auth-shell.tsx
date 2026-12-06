import Link from "next/link";
import { BrandLogo, SLOGAN } from "@/components/brand";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-navy-700 p-10 text-white md:flex md:flex-col md:justify-between">
        <div className="absolute inset-0 opacity-[.07]" style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "22px 22px" }} />
        <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-leaf-500/25 blur-3xl" />
        <Link href="/" className="relative no-underline"><BrandLogo invert /></Link>
        <div className="relative">
          <p className="text-3xl font-extrabold leading-snug">{SLOGAN.split(". ").map((s, i) => <span key={i} className={i === 1 ? "block text-leaf-400" : "block"}>{s.replace(/\.$/, "")}.</span>)}</p>
        </div>
        <p className="relative text-xs text-navy-200">Universidade Corporativa de Saúde, Segurança, Meio Ambiente e Qualidade</p>
      </div>
      <div className="flex items-center justify-center bg-surface px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-8 md:hidden"><BrandLogo /></div>
          <div className="card p-7 md:p-8">
            <h1 className="text-2xl font-bold">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

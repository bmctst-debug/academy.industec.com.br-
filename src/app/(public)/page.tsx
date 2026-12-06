import Link from "next/link";
import { Award, BarChart3, ClipboardCheck, GraduationCap, QrCode, ShieldCheck } from "lucide-react";
import { BrandLogo, SLOGAN } from "@/components/brand";

const FEATURES = [
  { icon: GraduationCap, title: "Biblioteca de treinamentos", text: "Cursos de SSMAQ com vídeos, documentos e avaliações, organizados por categoria e versionados." },
  { icon: ClipboardCheck, title: "Avaliações configuráveis", text: "Banco de questões, sorteio, nota mínima, tentativas e tempo de prova definidos por curso." },
  { icon: Award, title: "Certificados com QR Code", text: "Emissão automática após cumprimento dos critérios, com código único, hash e histórico." },
  { icon: QrCode, title: "Validação pública", text: "Qualquer pessoa confirma a autenticidade sem acesso a dados pessoais sensíveis." },
  { icon: ShieldCheck, title: "Matriz de capacitação", text: "Requisitos por função e contrato, com alertas de pendência e vencimento." },
  { icon: BarChart3, title: "Indicadores gerenciais", text: "Conformidade, horas de treinamento e desempenho, com exportação em Excel e PDF." },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-20 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <BrandLogo size="sm" />
          <nav className="flex items-center gap-2">
            <Link href="/validar" className="btn-ghost btn-sm hidden sm:inline-flex">Validar certificado</Link>
            <Link href="/login" className="btn-primary btn-sm">Entrar</Link>
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden bg-navy-700 text-white">
        <div className="absolute inset-0 opacity-[.07]" style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "22px 22px" }} />
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-leaf-500/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-[1.2fr_1fr] md:py-24">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-leaf-300">
              Universidade Corporativa de SSMAQ
            </p>
            <h1 className="text-4xl font-extrabold leading-tight text-white md:text-5xl">
              Industec <span className="text-leaf-400">+ Segura</span> Academy
            </h1>
            <p className="mt-5 max-w-xl text-lg text-navy-100">{SLOGAN}</p>
            <p className="mt-3 max-w-xl text-sm text-navy-200">
              Capacitação em Saúde, Segurança, Meio Ambiente e Qualidade para indústria, construção, montagem eletromecânica, manutenção, energia, mineração, siderurgia, óleo e gás e operações portuárias.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login" className="btn-accent">Acessar a plataforma</Link>
              <Link href="/validar" className="btn border border-white/30 text-white hover:bg-white/10">Validar um certificado</Link>
            </div>
          </div>
          <div className="hidden md:block">
            <div className="rounded-3xl bg-white/5 p-6 ring-1 ring-white/15 backdrop-blur">
              <div className="rounded-2xl bg-white p-5 text-slate-800 shadow-2xl">
                <p className="text-xs font-bold uppercase tracking-widest text-leaf-600">Minha trilha</p>
                {[
                  ["Percepção de riscos", 100],
                  ["Permissão de Trabalho", 64],
                  ["Bloqueio e etiquetagem (LOTO)", 20],
                ].map(([t, p]) => (
                  <div key={t as string} className="mt-4">
                    <div className="flex justify-between text-sm"><span className="font-medium text-navy-700">{t}</span><span className="text-slate-500">{p}%</span></div>
                    <div className="mt-1.5 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-leaf-500" style={{ width: `${p}%` }} /></div>
                  </div>
                ))}
                <p className="mt-5 text-[11px] text-slate-400">Ilustração da interface</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-2xl font-bold">Tudo o que a gestão de capacitação precisa, em um só lugar</h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="card p-6 transition hover:-translate-y-1 hover:shadow-lg">
              <div className="mb-3 inline-flex rounded-xl bg-navy-50 p-2.5 text-navy-500"><f.icon className="h-5 w-5" /></div>
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-slate-500">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-100 bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:justify-between">
          <span>© {new Date().getFullYear()} Industec — Soluções eficazes com segurança e qualidade</span>
          <span className="flex gap-4"><Link href="/privacidade">Política de privacidade</Link><Link href="/validar">Validar certificado</Link></span>
        </div>
      </footer>
    </div>
  );
}

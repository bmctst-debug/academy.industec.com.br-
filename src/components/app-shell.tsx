"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { clsx } from "clsx";
import {
  Award, BarChart3, Bell, BookOpen, Building2, ClipboardList, FileSpreadsheet, GraduationCap, LayoutDashboard, LogOut, Menu, Network, ScrollText, Settings2, ShieldCheck, Users, X, UserCog,
} from "lucide-react";
import { BrandLogo } from "./brand";

const ICONS = { LayoutDashboard, BookOpen, GraduationCap, Award, ShieldCheck, FileSpreadsheet, ScrollText, Users, Network, Settings2, Building2, ClipboardList, Bell, BarChart3, UserCog };
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; section?: string; badge?: number };

export function AppShell({
  nav, user, org, orgs, children, logout, switchOrg, demo,
}: {
  nav: NavItem[];
  user: { name: string; roleLabel: string };
  org: { id: string; name: string } | null;
  orgs: { id: string; name: string }[];
  children: React.ReactNode;
  logout: () => Promise<void>;
  switchOrg: (fd: FormData) => Promise<void>;
  demo: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const sections = Array.from(new Set(nav.map((n) => n.section ?? "")));

  const sidebar = (
    <div className="flex h-full flex-col bg-navy-700 text-white">
      <div className="flex items-center justify-between px-5 py-5">
        <Link href="/app" className="no-underline" onClick={() => setOpen(false)}><BrandLogo size="sm" invert /></Link>
        <button className="rounded-lg p-2 text-white/70 hover:bg-white/10 lg:hidden" onClick={() => setOpen(false)} aria-label="Fechar menu"><X className="h-5 w-5" /></button>
      </div>
      {orgs.length > 1 ? (
        <form action={switchOrg} className="px-4 pb-3">
          <label htmlFor="orgId" className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-navy-200">Empresa</label>
          <select id="orgId" name="orgId" defaultValue={org?.id} onChange={(e) => e.currentTarget.form?.requestSubmit()} className="w-full rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-sm text-white">
            {orgs.map((o) => <option key={o.id} value={o.id} className="text-slate-800">{o.name}</option>)}
          </select>
        </form>
      ) : org ? (
        <p className="px-5 pb-3 text-xs font-medium text-navy-200">{org.name}</p>
      ) : null}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4" aria-label="Navegação principal">
        {sections.map((sec) => (
          <div key={sec}>
            {sec && <p className="mb-1 px-3 text-[10px] font-bold uppercase tracking-widest text-navy-300">{sec}</p>}
            <ul className="space-y-0.5">
              {nav.filter((n) => (n.section ?? "") === sec).map((n) => {
                const Icon = ICONS[n.icon];
                const active = n.href === "/app" ? pathname === "/app" : pathname.startsWith(n.href);
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={clsx(
                        "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium no-underline transition",
                        active ? "bg-white text-navy-700 shadow" : "text-navy-100 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <Icon className={clsx("h-4 w-4", active ? "text-leaf-600" : "text-navy-300 group-hover:text-leaf-400")} />
                      <span className="flex-1">{n.label}</span>
                      {!!n.badge && <span className="rounded-full bg-leaf-500 px-1.5 text-[10px] font-bold text-white">{n.badge}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-4">
        <Link href="/app/conta" className="block rounded-lg px-2 py-1.5 no-underline hover:bg-white/10" onClick={() => setOpen(false)}>
          <p className="truncate text-sm font-semibold text-white">{user.name}</p>
          <p className="text-xs text-navy-200">{user.roleLabel}</p>
        </Link>
        <form action={logout}>
          <button className="mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-navy-100 hover:bg-white/10"><LogOut className="h-4 w-4" /> Sair</button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">Pular para o conteúdo</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-900/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85%] shadow-2xl">{sidebar}</aside>
        </div>
      )}
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-2.5 backdrop-blur lg:hidden">
        <button className="rounded-lg p-2 text-navy-600 hover:bg-navy-50" onClick={() => setOpen(true)} aria-label="Abrir menu"><Menu className="h-6 w-6" /></button>
        <BrandLogo size="sm" />
      </header>
      {demo && (
        <div className="bg-warn-50 px-4 py-1.5 text-center text-xs font-semibold text-amber-900">AMBIENTE DE DEMONSTRAÇÃO — os dados desta empresa são fictícios e servem apenas para avaliação da plataforma.</div>
      )}
      <main id="conteudo" className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">{children}</main>
    </div>
  );
}

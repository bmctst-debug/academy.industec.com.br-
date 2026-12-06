import Link from "next/link";
import { clsx } from "clsx";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: string; actions?: React.ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow && <p className="mb-1 text-xs font-bold uppercase tracking-widest text-leaf-600">{eyebrow}</p>}
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, icon: Icon, tone = "navy" }: { label: string; value: React.ReactNode; hint?: string; icon: LucideIcon; tone?: "navy" | "leaf" | "warn" | "danger" | "slate" }) {
  const tones = {
    navy: "bg-navy-50 text-navy-500",
    leaf: "bg-leaf-50 text-leaf-600",
    warn: "bg-warn-50 text-warn",
    danger: "bg-danger-50 text-danger",
    slate: "bg-slate-100 text-slate-600",
  };
  return (
    <div className="card flex items-start gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className={clsx("rounded-xl p-2.5", tones[tone])}>
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-bold text-navy-700 tabular-nums">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
      </div>
    </div>
  );
}

const BADGE_TONES = {
  green: "bg-leaf-50 text-leaf-700 ring-1 ring-leaf-200",
  blue: "bg-navy-50 text-navy-600 ring-1 ring-navy-100",
  gray: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
  amber: "bg-warn-50 text-warn ring-1 ring-amber-200",
  red: "bg-danger-50 text-danger ring-1 ring-red-200",
} as const;

export function Badge({ tone = "gray", children }: { tone?: keyof typeof BADGE_TONES; children: React.ReactNode }) {
  return <span className={clsx("chip", BADGE_TONES[tone])}>{children}</span>;
}

export function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return (
    <div role="status" className={clsx("mb-5 flex items-start gap-2 rounded-xl border px-4 py-3 text-sm", error ? "border-red-200 bg-danger-50 text-danger" : "border-leaf-200 bg-leaf-50 text-leaf-800")}>
      {error ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
      <span>{error ?? ok}</span>
    </div>
  );
}

export function Notice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" }) {
  return (
    <div className={clsx("flex items-start gap-2 rounded-xl border px-4 py-3 text-sm", tone === "warn" ? "border-amber-200 bg-warn-50 text-amber-900" : "border-navy-100 bg-navy-50 text-navy-700")}>
      {tone === "warn" ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <Info className="mt-0.5 h-4 w-4 shrink-0" />}
      <div>{children}</div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-3 rounded-2xl bg-navy-50 p-3 text-navy-400">
        <Icon className="h-7 w-7" />
      </div>
      <p className="font-semibold text-navy-700">{title}</p>
      {text && <p className="mt-1 max-w-md text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Field({ label, name, hint, children }: { label: string; name?: string; hint?: string; children?: React.ReactNode }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export function ProgressBar({ value, tone = "leaf" }: { value: number; tone?: "leaf" | "navy" }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className={clsx("h-full rounded-full transition-all duration-500", tone === "leaf" ? "bg-leaf-500" : "bg-navy-500")} style={{ width: `${v}%` }} />
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-500 no-underline hover:text-navy-500">
      ← {children}
    </Link>
  );
}

export function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="card overflow-x-auto">{children}</div>;
}

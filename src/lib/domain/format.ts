/** Funções puras de formatação e proteção de dados pessoais. */

export function onlyDigits(v: string): string {
  return v.replace(/\D/g, "");
}

export function isValidCpf(raw: string): boolean {
  const cpf = onlyDigits(raw);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

/** ***.***.*89-01 — exibe apenas os 4 últimos dígitos. */
export function maskCpfLast4(last4: string | null | undefined): string | null {
  if (!last4 || last4.length !== 4) return null;
  return `***.***.*${last4.slice(0, 2)}-${last4.slice(2)}`;
}

/** "Maria Aparecida da Silva" -> "Maria A. da S." — para a página pública de validação. */
export function maskPublicName(full: string): string {
  const particles = new Set(["da", "de", "do", "das", "dos", "e"]);
  const parts = full.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] ?? "";
  const maskPart = (p: string) => {
    if (particles.has(p.toLowerCase())) return p.toLowerCase();
    if (/^\(.*\)$/.test(p)) return p; // anotações como "(demo)"
    const letter = p.match(/\p{L}/u)?.[0];
    return letter ? `${letter.toUpperCase()}.` : p;
  };
  return [parts[0], ...parts.slice(1).map(maskPart)].join(" ");
}

export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date(d));
}

export function fmtDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(d));
}

export function fmtHours(h: number | string | { toString(): string } | null | undefined): string {
  if (h === null || h === undefined) return "não definida";
  const n = Number(h.toString());
  return `${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} h`;
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  if (d.getDate() < day) d.setDate(0); // ex.: 31/01 + 1 mês = 28/02
  return d;
}

export function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

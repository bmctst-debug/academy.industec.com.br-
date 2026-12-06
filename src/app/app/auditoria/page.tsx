import Link from "next/link";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, TableWrap } from "@/components/ui";
import { fmtDateTime } from "@/lib/domain/format";

export const metadata = { title: "Auditoria" };
const PAGE = 50;

export default async function Page({ searchParams }: { searchParams: Promise<{ p?: string; acao?: string; entidade?: string }> }) {
  const ctx = await requireOrg("audit.view");
  const sp = await searchParams;
  const p = Math.max(1, Number(sp.p ?? 1));
  const where = { organizationId: ctx.orgId, ...(sp.acao && { action: { contains: sp.acao } }), ...(sp.entidade && { entity: sp.entidade }) };
  const [logs, total] = await Promise.all([
    db.auditLog.findMany({ where, include: { actor: { select: { name: true, email: true } } }, orderBy: { createdAt: "desc" }, skip: (p - 1) * PAGE, take: PAGE }),
    db.auditLog.count({ where }),
  ]);
  const q = (n: number) => `?${new URLSearchParams({ ...(sp.acao && { acao: sp.acao }), ...(sp.entidade && { entidade: sp.entidade }), p: String(n) })}`;
  return (
    <>
      <PageHeader title="Trilha de auditoria" subtitle="Registros somente-inserção, protegidos no banco contra alteração e exclusão." actions={<a href="/api/reports/auditoria?formato=xlsx" className="btn-ghost btn-sm">Exportar Excel</a>} />
      <form className="mb-3 flex flex-wrap gap-2">
        <input name="acao" defaultValue={sp.acao} placeholder="Ação (ex.: certificate)" className="input w-auto" aria-label="Ação" />
        <input name="entidade" defaultValue={sp.entidade} placeholder="Entidade (ex.: Certificate)" className="input w-auto" aria-label="Entidade" />
        <button className="btn-primary btn-sm">Filtrar</button>
      </form>
      <TableWrap>
        <table className="table">
          <thead><tr><th>Data/hora</th><th>Usuário</th><th>Ação</th><th>Entidade</th><th>Detalhes</th><th>IP</th></tr></thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap text-xs">{fmtDateTime(l.createdAt)}</td>
                <td className="text-xs">{l.actor ? l.actor.name : "sistema"}</td>
                <td className="font-mono text-xs">{l.action}</td>
                <td className="text-xs">{l.entity}<span className="block font-mono text-[10px] text-slate-400">{l.entityId}</span></td>
                <td className="max-w-xs truncate font-mono text-[10px] text-slate-500">{l.data ? JSON.stringify(l.data) : ""}</td>
                <td className="text-xs">{l.ip ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
        <span>{total} registro(s)</span>
        <div className="flex gap-2">
          {p > 1 && <Link href={q(p - 1)} className="btn-ghost btn-sm">← Anteriores</Link>}
          {p * PAGE < total && <Link href={q(p + 1)} className="btn-ghost btn-sm">Próximos →</Link>}
        </div>
      </div>
    </>
  );
}

import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { createOrganizationAction, toggleOrganizationAction } from "@/lib/actions/admin";
import { Badge, Flash, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { fmtDate } from "@/lib/domain/format";

export const metadata = { title: "Empresas" };

export default async function Page({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const ctx = await requireAuth();
  if (!ctx.user.isSuperAdmin) redirect("/app?error=acesso-negado");
  const sp = await searchParams;
  const orgs = await db.organization.findMany({ include: { _count: { select: { members: true, courses: true, certificates: true } } }, orderBy: { name: "asc" } });
  return (
    <>
      <Flash ok={sp.ok} error={sp.error} />
      <PageHeader title="Empresas (multiempresa)" subtitle="Cada empresa tem dados totalmente isolados: usuários, cursos, matriz, certificados e auditoria." />
      <form action={createOrganizationAction} className="card mb-6 grid gap-3 p-5 md:grid-cols-[1fr_220px_auto] md:items-end">
        <div><label className="label" htmlFor="name">Razão social / nome</label><input id="name" name="name" className="input" required /></div>
        <div><label className="label" htmlFor="cnpj">CNPJ</label><input id="cnpj" name="cnpj" className="input" inputMode="numeric" /></div>
        <SubmitButton>Criar empresa</SubmitButton>
      </form>
      <TableWrap>
        <table className="table">
          <thead><tr><th>Empresa</th><th>Usuários</th><th>Cursos</th><th>Certificados</th><th>Criada</th><th>Situação</th><th></th></tr></thead>
          <tbody>
            {orgs.map((o) => (
              <tr key={o.id}>
                <td className="font-medium text-navy-700">{o.name} {o.isDemo && <Badge tone="amber">demonstração</Badge>}<p className="text-xs text-slate-400">{o.cnpj ?? "—"}</p></td>
                <td>{o._count.members}</td><td>{o._count.courses}</td><td>{o._count.certificates}</td><td className="text-xs">{fmtDate(o.createdAt)}</td>
                <td><Badge tone={o.active ? "green" : "gray"}>{o.active ? "Ativa" : "Inativa"}</Badge></td>
                <td><form action={toggleOrganizationAction}><input type="hidden" name="id" value={o.id} /><SubmitButton className="btn-ghost btn-sm" confirm={o.active ? "Desativar a empresa? Usuários perderão o acesso." : undefined}>{o.active ? "Desativar" : "Ativar"}</SubmitButton></form></td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </>
  );
}

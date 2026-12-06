import Link from "next/link";
import { KeyRound, UserPlus } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { createUserAction } from "@/lib/actions/admin";
import { readSecretFlash } from "@/lib/flash";
import { Badge, Flash, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { MemberFields, loadStructure } from "@/components/member-fields";
import { ROLE_LABEL } from "@/lib/rbac";
import { fmtDateTime } from "@/lib/domain/format";

export const metadata = { title: "Usuários" };

export default async function Page({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; q?: string; perfil?: string }> }) {
  const ctx = await requireOrg("users.manage");
  const sp = await searchParams;
  const where: Prisma.MemberWhereInput = {
    organizationId: ctx.orgId,
    ...(sp.perfil && { role: sp.perfil as "EMPLOYEE" }),
    ...(sp.q && { OR: [{ user: { name: { contains: sp.q, mode: "insensitive" } } }, { user: { email: { contains: sp.q, mode: "insensitive" } } }, { registration: { contains: sp.q } }] }),
  };
  const [members, o, secret] = await Promise.all([
    db.member.findMany({ where, include: { user: true, jobFunction: true, contract: true }, orderBy: [{ active: "desc" }, { user: { name: "asc" } }], take: 500 }),
    loadStructure(db, ctx.orgId),
    readSecretFlash(),
  ]);
  const [secretEmail, secretPw] = secret?.split("|") ?? [];
  return (
    <>
      <Flash ok={sp.ok} error={sp.error} />
      {secretPw && sp.ok && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-navy-200 bg-navy-50 p-4 text-sm text-navy-700">
          <KeyRound className="mt-0.5 h-4 w-4" />
          <p>Senha temporária de <strong>{secretEmail}</strong>: <code className="rounded bg-white px-2 py-0.5 font-mono">{secretPw}</code> — exibida apenas agora. O usuário deverá trocá-la no primeiro acesso.</p>
        </div>
      )}
      <PageHeader title="Usuários" subtitle="Colaboradores, gestores, instrutores e auditores vinculados à empresa." />
      <details className="card mb-6 p-5" open={members.length <= 1}>
        <summary className="flex cursor-pointer items-center gap-2 font-semibold text-navy-600"><UserPlus className="h-4 w-4" /> Cadastrar usuário</summary>
        <form action={createUserAction} className="mt-4 grid gap-4 md:grid-cols-3">
          <div><label className="label" htmlFor="name">Nome completo</label><input id="name" name="name" className="input" required /></div>
          <div><label className="label" htmlFor="email">E-mail</label><input id="email" name="email" type="email" className="input" required /></div>
          <div><label className="label" htmlFor="cpf">CPF (opcional, armazenado criptografado)</label><input id="cpf" name="cpf" className="input" inputMode="numeric" /></div>
          <MemberFields o={o} />
          <div className="md:col-span-3"><SubmitButton>Cadastrar</SubmitButton></div>
        </form>
      </details>
      <form className="mb-3 flex flex-col gap-2 sm:flex-row">
        <input name="q" defaultValue={sp.q} placeholder="Buscar nome, e-mail ou matrícula" className="input" aria-label="Buscar" />
        <select name="perfil" defaultValue={sp.perfil ?? ""} className="input sm:w-64" aria-label="Perfil"><option value="">Todos os perfis</option>{Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <button className="btn-primary">Filtrar</button>
      </form>
      <TableWrap>
        <table className="table">
          <thead><tr><th>Nome</th><th>Perfil</th><th>Função</th><th>Contrato</th><th>Último acesso</th><th></th></tr></thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id} className={m.active ? "" : "opacity-50"}>
                <td><p className="font-medium text-navy-700">{m.user.name}</p><p className="text-xs text-slate-400">{m.user.email}{m.registration && ` · mat. ${m.registration}`}</p></td>
                <td><Badge tone={m.role === "SSMA_ADMIN" ? "blue" : "gray"}>{ROLE_LABEL[m.role]}</Badge>{!m.active && <Badge tone="red">inativo</Badge>}</td>
                <td className="text-xs">{m.jobFunction?.name ?? "—"}</td>
                <td className="text-xs">{m.contract?.code ?? "—"}</td>
                <td className="text-xs">{fmtDateTime(m.user.lastLoginAt)}</td>
                <td className="text-right"><Link href={`/app/admin/usuarios/${m.id}`} className="btn-ghost btn-sm">Editar</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </>
  );
}

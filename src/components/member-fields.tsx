import type { Contract, Department, JobFunction, Project, Unit } from "@prisma/client";
import { ROLE_LABEL } from "@/lib/rbac";

export type StructureOptions = { functions: JobFunction[]; contracts: Contract[]; projects: (Project & { contract: Contract })[]; departments: Department[]; units: Unit[] };

export function MemberFields({ o, d }: { o: StructureOptions; d?: { role?: string; registration?: string | null; jobFunctionId?: string | null; contractId?: string | null; projectId?: string | null; departmentId?: string | null; unitId?: string | null } }) {
  const sel = (name: string, label: string, items: { id: string; label: string }[], value?: string | null) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <select id={name} name={name} defaultValue={value ?? ""} className="input"><option value="">—</option>{items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</select>
    </div>
  );
  return (
    <>
      <div>
        <label className="label" htmlFor="role">Perfil de acesso</label>
        <select id="role" name="role" defaultValue={d?.role ?? "EMPLOYEE"} className="input">{Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
      <div><label className="label" htmlFor="registration">Matrícula</label><input id="registration" name="registration" defaultValue={d?.registration ?? ""} className="input" /></div>
      {sel("jobFunctionId", "Função", o.functions.map((f) => ({ id: f.id, label: f.name })), d?.jobFunctionId)}
      {sel("contractId", "Contrato (escopo do gestor)", o.contracts.map((c) => ({ id: c.id, label: `${c.code} — ${c.name}` })), d?.contractId)}
      {sel("projectId", "Projeto", o.projects.map((p) => ({ id: p.id, label: `${p.contract.code} · ${p.name}` })), d?.projectId)}
      {sel("departmentId", "Área", o.departments.map((x) => ({ id: x.id, label: x.name })), d?.departmentId)}
      {sel("unitId", "Unidade", o.units.map((x) => ({ id: x.id, label: x.name })), d?.unitId)}
    </>
  );
}

export async function loadStructure(db: typeof import("@/lib/db").db, orgId: string): Promise<StructureOptions> {
  const [functions, contracts, projects, departments, units] = await Promise.all([
    db.jobFunction.findMany({ where: { organizationId: orgId }, orderBy: { name: "asc" } }),
    db.contract.findMany({ where: { organizationId: orgId }, orderBy: { code: "asc" } }),
    db.project.findMany({ where: { contract: { organizationId: orgId } }, include: { contract: true }, orderBy: { name: "asc" } }),
    db.department.findMany({ where: { organizationId: orgId }, orderBy: { name: "asc" } }),
    db.unit.findMany({ where: { organizationId: orgId }, orderBy: { name: "asc" } }),
  ]);
  return { functions, contracts, projects, departments, units };
}

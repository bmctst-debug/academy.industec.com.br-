import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/rbac";
import { logoutAction, switchOrgAction } from "@/lib/actions/auth";
import { AppShell, type NavItem } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireAuth();
  const orgs = ctx.user.isSuperAdmin
    ? await db.organization.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } })
    : (await db.member.findMany({ where: { userId: ctx.user.id, active: true, organization: { active: true } }, select: { organization: { select: { id: true, name: true } } } })).map((m) => m.organization);
  if (!ctx.orgId && !ctx.user.isSuperAdmin) redirect("/login?error=sem-vinculo");
  // Troca obrigatória de senha (senha temporária)
  const path = (await headers()).get("x-pathname") ?? "";
  if (ctx.user.mustChangePassword && !path.startsWith("/app/conta")) redirect("/app/conta?force=1");

  const unread = await db.notification.count({ where: { userId: ctx.user.id, readAt: null, ...(ctx.orgId && { organizationId: ctx.orgId }) } });
  const c = ctx.can;
  const nav: NavItem[] = [
    ...(ctx.orgId
      ? ([
          { href: "/app", label: c("dashboard.view") ? "Painel" : "Início", icon: "LayoutDashboard" },
          ...(c("learn") ? [{ href: "/app/meus-cursos", label: "Meus treinamentos", icon: "GraduationCap" }] : []),
          { href: "/app/cursos", label: "Biblioteca", icon: "BookOpen" },
          { href: "/app/certificados", label: "Certificados", icon: "Award" },
          { href: "/app/notificacoes", label: "Notificações", icon: "Bell", badge: unread },
        ] as NavItem[])
      : []),
    ...(ctx.orgId && (c("matrix.view") || c("enrollments.assign") || c("reports.export"))
      ? ([
          ...(c("matrix.view") ? [{ href: "/app/matriz", label: "Matriz de capacitação", icon: "ShieldCheck", section: "Gestão" }] : []),
          ...(c("enrollments.assign") ? [{ href: "/app/turmas", label: "Turmas e atribuições", icon: "ClipboardList", section: "Gestão" }] : []),
          ...(c("reports.export") ? [{ href: "/app/relatorios", label: "Relatórios", icon: "FileSpreadsheet", section: "Gestão" }] : []),
        ] as NavItem[])
      : []),
    ...(ctx.orgId && (c("courses.manage") || c("users.manage") || c("structure.manage") || c("audit.view"))
      ? ([
          ...(c("courses.manage") ? [{ href: "/app/admin/cursos", label: "Gestão de cursos", icon: "Settings2", section: "Administração" }] : []),
          ...(c("users.manage") ? [{ href: "/app/admin/usuarios", label: "Usuários", icon: "Users", section: "Administração" }] : []),
          ...(c("structure.manage") ? [{ href: "/app/admin/estrutura", label: "Estrutura organizacional", icon: "Network", section: "Administração" }] : []),
          ...(c("audit.view") ? [{ href: "/app/auditoria", label: "Auditoria", icon: "ScrollText", section: "Administração" }] : []),
        ] as NavItem[])
      : []),
    ...(ctx.user.isSuperAdmin ? ([{ href: "/app/admin/organizacoes", label: "Empresas", icon: "Building2", section: "Plataforma" }] as NavItem[]) : []),
  ];

  return (
    <AppShell
      nav={nav}
      user={{ name: ctx.user.name, roleLabel: ctx.user.isSuperAdmin ? "Superadministrador" : ctx.role ? ROLE_LABEL[ctx.role] : "" }}
      org={ctx.orgId ? { id: ctx.orgId, name: ctx.orgName! } : null}
      orgs={orgs}
      logout={logoutAction}
      switchOrg={switchOrgAction}
      demo={ctx.orgIsDemo}
    >
      {children}
    </AppShell>
  );
}

import Link from "next/link";
import { Bell } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { markNotificationsReadAction } from "@/lib/actions/learning";
import { EmptyState, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/domain/format";
import { NOTIFICATION_TYPES, type NotificationType } from "@/lib/notify";

export const metadata = { title: "Notificações" };

export default async function Page() {
  const ctx = await requireOrg();
  const items = await db.notification.findMany({ where: { userId: ctx.user.id, organizationId: ctx.orgId }, orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <>
      <PageHeader title="Notificações" actions={items.some((i) => !i.readAt) && <form action={markNotificationsReadAction}><button className="btn-ghost btn-sm">Marcar todas como lidas</button></form>} />
      {items.length === 0 ? <EmptyState icon={Bell} title="Nenhuma notificação" /> : (
        <ul className="card divide-y divide-slate-100">
          {items.map((n) => (
            <li key={n.id} className={`flex gap-3 p-4 ${n.readAt ? "" : "bg-navy-50/40"}`}>
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-slate-200" : "bg-leaf-500"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{NOTIFICATION_TYPES[n.type as NotificationType] ?? n.type} · {fmtDateTime(n.createdAt)}</p>
                <p className="font-medium text-navy-700">{n.link ? <Link href={n.link}>{n.title}</Link> : n.title}</p>
                {n.body && <p className="text-sm text-slate-500">{n.body}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

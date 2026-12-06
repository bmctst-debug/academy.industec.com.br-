import { requireAuth } from "@/lib/auth";
import { changePasswordAction } from "@/lib/actions/auth";
import { Flash, Notice, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { fmtDateTime } from "@/lib/domain/format";

export const metadata = { title: "Minha conta" };

export default async function Page({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; force?: string }> }) {
  const ctx = await requireAuth();
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Minha conta" subtitle={`${ctx.user.name} · ${ctx.user.email}`} />
      <Flash ok={sp.ok} error={sp.error} />
      {ctx.user.mustChangePassword && <div className="mb-5"><Notice tone="warn">Por segurança, defina uma nova senha antes de continuar.</Notice></div>}
      <div className="grid gap-6 lg:grid-cols-2">
        <form action={changePasswordAction} className="card space-y-4 p-6">
          <h2 className="font-semibold">Alterar senha</h2>
          <div><label className="label" htmlFor="current">Senha atual</label><input className="input" id="current" name="current" type="password" autoComplete="current-password" required /></div>
          <div><label className="label" htmlFor="password">Nova senha</label><input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={10} required /><p className="mt-1 text-xs text-slate-400">Mínimo de 10 caracteres, com letras e números.</p></div>
          <div><label className="label" htmlFor="confirm">Confirme a nova senha</label><input className="input" id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required /></div>
          <SubmitButton>Salvar</SubmitButton>
        </form>
        <div className="card p-6 text-sm text-slate-600">
          <h2 className="font-semibold text-navy-700">Privacidade (LGPD)</h2>
          <p className="mt-2">Ciência da política de privacidade: {ctx.user.privacyAcceptedAt ? fmtDateTime(ctx.user.privacyAcceptedAt) : "pendente"}.</p>
          <p className="mt-2">Para solicitar acesso, correção ou eliminação dos seus dados, contate o encarregado de dados da sua empresa. Registros de capacitação podem ter guarda obrigatória por exigência legal.</p>
        </div>
      </div>
    </>
  );
}

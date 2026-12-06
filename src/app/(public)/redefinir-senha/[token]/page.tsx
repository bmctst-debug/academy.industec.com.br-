import { resetPasswordAction } from "@/lib/actions/auth";
import { Flash } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { AuthShell } from "../../auth-shell";

export const metadata = { title: "Redefinir senha" };

export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  return (
    <AuthShell title="Defina uma nova senha" subtitle="Mínimo de 10 caracteres, com letras e números.">
      <Flash error={sp.error} />
      <form action={resetPasswordAction} className="space-y-4">
        <input type="hidden" name="token" value={token} />
        <div><label className="label" htmlFor="password">Nova senha</label><input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={10} required /></div>
        <div><label className="label" htmlFor="confirm">Confirme a senha</label><input className="input" id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required /></div>
        <SubmitButton className="btn-primary w-full">Salvar nova senha</SubmitButton>
      </form>
    </AuthShell>
  );
}

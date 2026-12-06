import Link from "next/link";
import { requestResetAction } from "@/lib/actions/auth";
import { Flash } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { AuthShell } from "../auth-shell";

export const metadata = { title: "Recuperar senha" };

export default async function Page({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  return (
    <AuthShell title="Recuperar senha" subtitle="Enviaremos um link de redefinição para o seu e-mail.">
      <Flash ok={sp.ok} />
      <form action={requestResetAction} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">E-mail</label>
          <input className="input" id="email" name="email" type="email" required />
        </div>
        <SubmitButton className="btn-primary w-full">Enviar link</SubmitButton>
      </form>
      <p className="mt-5 text-sm"><Link href="/login">← Voltar ao login</Link></p>
    </AuthShell>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { loginAction } from "@/lib/actions/auth";
import { getAuth } from "@/lib/auth";
import { Flash } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { AuthShell } from "../auth-shell";

export const metadata = { title: "Entrar" };

const ERRORS: Record<string, string> = { "sem-vinculo": "Seu usuário não possui vínculo ativo com uma empresa." };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  if (await getAuth()) redirect("/app");
  const sp = await searchParams;
  return (
    <AuthShell title="Acesse sua conta" subtitle="Use o e-mail cadastrado pela sua empresa.">
      <Flash ok={sp.ok} error={sp.error ? (ERRORS[sp.error] ?? sp.error) : undefined} />
      <form action={loginAction} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">E-mail</label>
          <input className="input" id="email" name="email" type="email" autoComplete="username" required />
        </div>
        <div>
          <label className="label" htmlFor="password">Senha</label>
          <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        <SubmitButton className="btn-primary w-full">Entrar</SubmitButton>
      </form>
      <div className="mt-5 flex justify-between text-sm">
        <Link href="/recuperar-senha">Esqueci minha senha</Link>
        <Link href="/validar">Validar certificado</Link>
      </div>
    </AuthShell>
  );
}

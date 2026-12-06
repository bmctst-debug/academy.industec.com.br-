import { redirect } from "next/navigation";
import { QrCode } from "lucide-react";
import { ValidateShell } from "@/components/public-shell";

export const metadata = { title: "Validar certificado" };

async function go(formData: FormData) {
  "use server";
  const code = String(formData.get("code") ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9-]{6,40}$/.test(code)) redirect("/validar?error=1");
  redirect(`/validar/${encodeURIComponent(code)}`);
}

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  return (
    <ValidateShell>
      <div className="card p-8 text-center">
        <div className="mx-auto mb-4 inline-flex rounded-2xl bg-navy-50 p-3 text-navy-500"><QrCode className="h-8 w-8" /></div>
        <h1 className="text-2xl font-bold">Validação de certificado</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">Escaneie o QR Code do certificado ou digite o código impresso (ex.: ISA-2026-ABCD-EFGH).</p>
        <form action={go} className="mx-auto mt-6 flex max-w-md flex-col gap-3 sm:flex-row">
          <label htmlFor="code" className="sr-only">Código do certificado</label>
          <input id="code" name="code" className="input font-mono uppercase" placeholder="ISA-0000-XXXX-XXXX" required />
          <button className="btn-primary">Verificar</button>
        </form>
        {sp.error && <p className="mt-3 text-sm text-danger">Código em formato inválido.</p>}
      </div>
    </ValidateShell>
  );
}

import "server-only";
import { cookies } from "next/headers";

/** Flash de uso único para segredos (ex.: senha temporária) — evita expor o valor na URL. */
export async function setSecretFlash(value: string) {
  (await cookies()).set("isa_flash", value, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", maxAge: 120, path: "/app/admin/usuarios" });
}
export async function readSecretFlash(): Promise<string | null> {
  return (await cookies()).get("isa_flash")?.value ?? null;
}

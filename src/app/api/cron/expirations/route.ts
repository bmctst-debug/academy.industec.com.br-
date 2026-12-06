import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { runExpirationAlerts } from "@/lib/services/expirations";

/** Agende diariamente (Vercel Cron, GitHub Actions, crontab): Authorization: Bearer $CRON_SECRET */
export async function GET(req: Request) {
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${env.cronSecret}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return new Response("Não autorizado", { status: 401 });
  return Response.json(await runExpirationAlerts());
}

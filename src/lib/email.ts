import "server-only";

export type Mail = { to: string; subject: string; text: string };

/** Envio de e-mail. EMAIL_DRIVER=console (padrão, dev) ou resend. */
export async function sendMail(mail: Mail): Promise<void> {
  const driver = process.env.EMAIL_DRIVER ?? "console";
  if (driver === "resend") {
    const key = process.env.RESEND_API_KEY;
    if (!key) throw new Error("RESEND_API_KEY não configurada");
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text }),
    });
    if (!res.ok) throw new Error(`Falha ao enviar e-mail (${res.status})`);
    return;
  }
  console.info(`\n[email:console] Para: ${mail.to}\nAssunto: ${mail.subject}\n${mail.text}\n`);
}

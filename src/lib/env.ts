function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (!v) throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
  return v;
}

export const env = {
  get appUrl() {
    return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  },
  get cronSecret() {
    return required("CRON_SECRET");
  },
  get encryptionKey() {
    const hex = required("DATA_ENCRYPTION_KEY");
    if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("DATA_ENCRYPTION_KEY deve ter 64 caracteres hexadecimais (32 bytes)");
    return Buffer.from(hex, "hex");
  },
  get isProd() {
    return process.env.NODE_ENV === "production";
  },
};

import "server-only";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createHash } from "node:crypto";

/**
 * Armazenamento privado de arquivos (vídeos, PDFs, certificados).
 * Arquivos NUNCA ficam em /public: são servidos por /api/assets/[id] e
 * /api/certificates/[id]/pdf após verificação de permissão.
 */
export interface StorageDriver {
  put(key: string, body: ReadableStream<Uint8Array> | Buffer, mime: string): Promise<{ size: number; sha256: string }>;
  size(key: string): Promise<number>;
  /** Lê o objeto (ou o intervalo [start, end] inclusive) como stream Web. */
  get(key: string, range?: { start: number; end: number }): Promise<ReadableStream<Uint8Array>>;
  getBuffer(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
  /** Drivers em nuvem: URL temporária de leitura (o navegador baixa direto do storage). */
  signedReadUrl?(key: string, expiresInSeconds: number): Promise<string>;
  /** Drivers em nuvem: URL temporária para o navegador enviar o arquivo direto ao storage. */
  signedUploadUrl?(key: string): Promise<string>;
  /** Drivers em nuvem: metadados do objeto (tamanho e ETag), ou null se não existir. */
  stat?(key: string): Promise<{ size: number; etag: string | null } | null>;
}

class LocalDriver implements StorageDriver {
  constructor(private root: string) {}
  private resolve(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(path.resolve(this.root) + path.sep)) throw new Error("Chave de armazenamento inválida");
    return full;
  }
  async put(key: string, body: ReadableStream<Uint8Array> | Buffer) {
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    const hash = createHash("sha256");
    let size = 0;
    const meter = new Transform({
      transform(chunk, _enc, cb) {
        hash.update(chunk);
        size += chunk.length;
        cb(null, chunk);
      },
    });
    const src = Buffer.isBuffer(body) ? Readable.from([body]) : Readable.fromWeb(body as import("node:stream/web").ReadableStream);
    await pipeline(src, meter, createWriteStream(full, { flags: "wx" }));
    return { size, sha256: hash.digest("hex") };
  }
  async size(key: string) {
    return (await stat(this.resolve(key))).size;
  }
  async get(key: string, range?: { start: number; end: number }) {
    const s = createReadStream(this.resolve(key), range ? { start: range.start, end: range.end } : undefined);
    return Readable.toWeb(s) as ReadableStream<Uint8Array>;
  }
  async getBuffer(key: string) {
    const { readFile } = await import("node:fs/promises");
    return readFile(this.resolve(key));
  }
  async remove(key: string) {
    await rm(this.resolve(key), { force: true });
  }
}

/**
 * Supabase Storage (bucket PRIVADO). Usa a service role key apenas no servidor.
 * Estrutura pronta; requer SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e SUPABASE_BUCKET.
 * Não foi exercitado contra um projeto Supabase real neste ambiente de desenvolvimento.
 */
class SupabaseDriver implements StorageDriver {
  constructor(private url: string, private key: string, private bucket: string) {}
  private obj(key: string) {
    return `${this.url}/storage/v1/object/${this.bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
  }
  private auth() {
    return { Authorization: `Bearer ${this.key}`, apikey: this.key };
  }
  async put(key: string, body: ReadableStream<Uint8Array> | Buffer, mime: string) {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(await new Response(body).arrayBuffer());
    const res = await fetch(this.obj(key), { method: "POST", headers: { ...this.auth(), "Content-Type": mime, "x-upsert": "false" }, body: new Uint8Array(buf) });
    if (!res.ok) throw new Error(`Supabase Storage: falha no upload (${res.status})`);
    return { size: buf.length, sha256: createHash("sha256").update(buf).digest("hex") };
  }
  async size(key: string) {
    const res = await fetch(this.obj(key), { method: "HEAD", headers: this.auth() });
    if (!res.ok) throw new Error(`Supabase Storage: objeto não encontrado (${res.status})`);
    return Number(res.headers.get("content-length") ?? 0);
  }
  async get(key: string, range?: { start: number; end: number }) {
    const res = await fetch(this.obj(key), { headers: { ...this.auth(), ...(range ? { Range: `bytes=${range.start}-${range.end}` } : {}) } });
    if (!res.ok || !res.body) throw new Error(`Supabase Storage: falha na leitura (${res.status})`);
    return res.body;
  }
  async getBuffer(key: string) {
    return Buffer.from(await new Response(await this.get(key)).arrayBuffer());
  }
  private path(key: string) {
    return `${this.bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
  }
  async signedReadUrl(key: string, expiresInSeconds: number) {
    const res = await fetch(`${this.url}/storage/v1/object/sign/${this.path(key)}`, { method: "POST", headers: { ...this.auth(), "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: expiresInSeconds }) });
    if (!res.ok) throw new Error(`Supabase Storage: falha ao assinar leitura (${res.status})`);
    const { signedURL } = (await res.json()) as { signedURL: string };
    return `${this.url}/storage/v1${signedURL}`;
  }
  async signedUploadUrl(key: string) {
    const res = await fetch(`${this.url}/storage/v1/object/upload/sign/${this.path(key)}`, { method: "POST", headers: this.auth() });
    if (!res.ok) throw new Error(`Supabase Storage: falha ao assinar upload (${res.status})`);
    const { url } = (await res.json()) as { url: string };
    return `${this.url}/storage/v1${url}`;
  }
  async stat(key: string) {
    const res = await fetch(this.obj(key), { method: "HEAD", headers: this.auth() });
    if (!res.ok) return null;
    return { size: Number(res.headers.get("content-length") ?? 0), etag: res.headers.get("etag") };
  }
  async remove(key: string) {
    await fetch(`${this.url}/storage/v1/object/${this.bucket}`, { method: "DELETE", headers: { ...this.auth(), "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: [key] }) });
  }
}

let driver: StorageDriver | null = null;
export function storage(): StorageDriver {
  if (driver) return driver;
  const kind = process.env.STORAGE_DRIVER ?? "local";
  if (kind === "supabase") {
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_BUCKET } = process.env;
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error("Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY");
    driver = new SupabaseDriver(SUPABASE_URL.replace(/\/$/, ""), SUPABASE_SERVICE_ROLE_KEY, SUPABASE_BUCKET ?? "academy-private");
  } else {
    driver = new LocalDriver(path.resolve(process.env.STORAGE_LOCAL_DIR ?? "./storage"));
  }
  return driver;
}

export const ALLOWED_UPLOADS: Record<string, { maxMb: number; kind: "VIDEO" | "PDF" | "CAPTION" | "IMAGE" }> = {
  "video/mp4": { maxMb: 1024, kind: "VIDEO" },
  "video/webm": { maxMb: 1024, kind: "VIDEO" },
  "application/pdf": { maxMb: 50, kind: "PDF" },
  "text/vtt": { maxMb: 2, kind: "CAPTION" },
  "image/png": { maxMb: 10, kind: "IMAGE" },
  "image/jpeg": { maxMb: 10, kind: "IMAGE" },
};

export function storageDriverName(): "local" | "supabase" {
  return process.env.STORAGE_DRIVER === "supabase" ? "supabase" : "local";
}

export function storageKeyFor(orgId: string, originalName: string) {
  const safe = originalName.normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80);
  const y = new Date().getFullYear();
  return `${orgId}/${y}/${crypto.randomUUID()}-${safe}`;
}

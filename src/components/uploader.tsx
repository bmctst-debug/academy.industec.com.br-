"use client";

import { useState } from "react";
import { Loader2, Upload, CheckCircle2 } from "lucide-react";

/** Envia o arquivo em streaming para /api/assets e grava o id em um input oculto. */
async function directUpload(file: File, mime: string) {
  const post = (body: unknown) => fetch("/api/assets/direct", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const s = await post({ step: "sign", name: file.name, mime, size: file.size });
  const signed = await s.json().catch(() => ({}));
  if (!s.ok) return { ok: false, data: signed };
  const up = await fetch(signed.uploadUrl, { method: "PUT", headers: { "Content-Type": mime }, body: file });
  if (!up.ok) return { ok: false, data: { error: `Falha no envio ao armazenamento (${up.status}).` } };
  const c = await post({ step: "confirm", key: signed.key, name: file.name, mime });
  return { ok: c.ok, data: await c.json().catch(() => ({})) };
}

export function Uploader({ name, accept, label, current, durationName, direct = false }: { name: string; accept: string; label: string; current?: string | null; durationName?: string; direct?: boolean }) {
  const [assetId, setAssetId] = useState(current ?? "");
  const [state, setState] = useState<"idle" | "uploading" | "done" | "error">(current ? "done" : "idle");
  const [msg, setMsg] = useState(current ? "Arquivo atual mantido" : "");
  const [duration, setDuration] = useState<string>("");

  async function onFile(file: File) {
    setState("uploading");
    setMsg(`Enviando ${file.name}…`);
    if (durationName && file.type.startsWith("video/")) {
      const url = URL.createObjectURL(file);
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => {
        if (Number.isFinite(v.duration)) setDuration(String(Math.round(v.duration)));
        URL.revokeObjectURL(url);
      };
      v.src = url;
    }
    const mime = file.type || (file.name.endsWith(".vtt") ? "text/vtt" : "");
    let ok: boolean;
    let data: { id?: string; size?: number; error?: string };
    if (direct) {
      ({ ok, data } = await directUpload(file, mime));
    } else {
      const res = await fetch("/api/assets", { method: "PUT", headers: { "Content-Type": mime, "X-File-Name": encodeURIComponent(file.name) }, body: file });
      ok = res.ok;
      data = await res.json().catch(() => ({}));
    }
    if (!ok) {
      setState("error");
      setMsg(data.error ?? "Falha no envio.");
      return;
    }
    setAssetId(data.id ?? "");
    setState("done");
    setMsg(`${file.name} enviado (${((data.size ?? 0) / 1024 / 1024).toFixed(1)} MB)`);
  }

  return (
    <div>
      <span className="label">{label}</span>
      <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-sm text-slate-600 hover:border-navy-300">
        {state === "uploading" ? <Loader2 className="h-4 w-4 animate-spin" /> : state === "done" ? <CheckCircle2 className="h-4 w-4 text-leaf-600" /> : <Upload className="h-4 w-4" />}
        <span className={state === "error" ? "text-danger" : ""}>{msg || "Selecionar arquivo"}</span>
        <input type="file" accept={accept} className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      </label>
      <input type="hidden" name={name} value={assetId} />
      {durationName && <input type="hidden" name={durationName} value={duration} />}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Gauge, Timer } from "lucide-react";

const BEAT_MS = 15_000;

async function beat(body: { enrollmentId: string; lessonId: string; position?: number; duration?: number }) {
  try {
    const res = await fetch("/api/progress", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ position: 0, ...body }), keepalive: true });
    if (!res.ok) return null;
    return (await res.json()) as { secondsSpent: number; maxPosition: number; completed: boolean; canComplete?: boolean };
  } catch {
    return null;
  }
}

export function VideoPlayer({ enrollmentId, lessonId, src, captionsSrc, resumeAt, initialMax, duration, completed: initiallyCompleted, readOnly }: {
  enrollmentId: string; lessonId: string; src: string; captionsSrc?: string; resumeAt: number; initialMax: number; duration: number | null; completed: boolean; readOnly: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [rate, setRate] = useState(1);
  const [maxPos, setMaxPos] = useState(initialMax);
  const [dur, setDur] = useState(duration ?? 0);
  const [completed, setCompleted] = useState(initiallyCompleted);
  const router = useRouter();

  const send = useCallback(async () => {
    const v = ref.current;
    if (!v || readOnly) return;
    const r = await beat({ enrollmentId, lessonId, position: v.currentTime, duration: Number.isFinite(v.duration) ? v.duration : undefined });
    if (r) {
      setMaxPos(r.maxPosition);
      if (r.completed && !completed) {
        setCompleted(true);
        router.refresh();
      }
    }
  }, [enrollmentId, lessonId, readOnly, completed, router]);

  useEffect(() => {
    if (readOnly) return;
    void beat({ enrollmentId, lessonId, position: resumeAt }); // registra início
    const t = setInterval(() => {
      if (ref.current && !ref.current.paused) void send();
    }, BEAT_MS);
    return () => clearInterval(t);
  }, [enrollmentId, lessonId, resumeAt, send, readOnly]);

  useEffect(() => {
    if (ref.current) ref.current.playbackRate = rate;
  }, [rate]);

  const pct = dur ? Math.min(100, (maxPos / dur) * 100) : 0;
  return (
    <div>
      <div className="overflow-hidden rounded-2xl bg-black shadow-card">
        <video
          ref={ref}
          src={src}
          controls
          controlsList="nodownload"
          playsInline
          preload="metadata"
          className="aspect-video w-full"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            setDur(v.duration);
            if (resumeAt > 0 && resumeAt < v.duration - 3) v.currentTime = resumeAt;
            v.playbackRate = rate;
          }}
          onPause={() => void send()}
          onEnded={() => void send()}
          onContextMenu={(e) => e.preventDefault()}
        >
          {captionsSrc && <track kind="subtitles" src={captionsSrc} srcLang="pt-BR" label="Português" default />}
        </video>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
        <label className="flex items-center gap-2 text-slate-600">
          <Gauge className="h-4 w-4" /> Velocidade
          <select value={rate} onChange={(e) => setRate(Number(e.target.value))} className="rounded-lg border border-slate-300 px-2 py-1">
            {[0.75, 1, 1.25, 1.5, 1.75, 2].map((r) => <option key={r} value={r}>{r}x</option>)}
          </select>
        </label>
        <span className="flex items-center gap-2 text-slate-600">
          {completed ? <><CheckCircle2 className="h-4 w-4 text-leaf-600" /> Aula concluída</> : <>Assistido: {Math.round(pct)}% (mínimo 90%)</>}
        </span>
      </div>
    </div>
  );
}

export function StudyTimer({ enrollmentId, lessonId, initialSeconds, minSeconds, completed, readOnly, children }: {
  enrollmentId: string; lessonId: string; initialSeconds: number; minSeconds: number; completed: boolean; readOnly: boolean; children: React.ReactNode;
}) {
  const [seconds, setSeconds] = useState(initialSeconds);
  const [serverSeconds, setServerSeconds] = useState(initialSeconds);
  useEffect(() => {
    if (readOnly || completed) return;
    void beat({ enrollmentId, lessonId }).then((r) => r && setServerSeconds(r.secondsSpent));
    const tick = setInterval(() => {
      if (document.visibilityState === "visible") setSeconds((s) => s + 1);
    }, 1000);
    const hb = setInterval(() => {
      if (document.visibilityState === "visible") void beat({ enrollmentId, lessonId }).then((r) => {
        if (r) {
          setServerSeconds(r.secondsSpent);
          setSeconds(r.secondsSpent);
        }
      });
    }, BEAT_MS);
    return () => {
      clearInterval(tick);
      clearInterval(hb);
    };
  }, [enrollmentId, lessonId, completed, readOnly]);
  const ready = completed || serverSeconds >= minSeconds;
  const remaining = Math.max(0, minSeconds - seconds);
  return (
    <div className="card mt-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-center gap-2 text-sm text-slate-600">
        {completed ? <><CheckCircle2 className="h-4 w-4 text-leaf-600" /> Aula concluída</> : <><Timer className="h-4 w-4" /> {ready ? "Tempo mínimo de estudo cumprido." : `Tempo mínimo de estudo: faltam ~${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`}</>}
      </p>
      {!completed && !readOnly && <div className={ready ? "" : "pointer-events-none opacity-50"} aria-disabled={!ready}>{children}</div>}
    </div>
  );
}

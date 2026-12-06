"use client";

import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";

/** Cronômetro da prova; ao zerar, envia o formulário automaticamente. */
export function ExamTimer({ deadline, formId }: { deadline: string; formId: string }) {
  const end = new Date(deadline).getTime();
  const [left, setLeft] = useState(() => Math.max(0, end - Date.now()));
  const sent = useRef(false);
  useEffect(() => {
    const t = setInterval(() => {
      const l = Math.max(0, end - Date.now());
      setLeft(l);
      if (l === 0 && !sent.current) {
        sent.current = true;
        (document.getElementById(formId) as HTMLFormElement | null)?.requestSubmit();
      }
    }, 500);
    return () => clearInterval(t);
  }, [end, formId]);
  const s = Math.floor(left / 1000);
  const low = s < 60;
  return (
    <div className={`sticky top-16 z-10 ml-auto flex w-fit items-center gap-2 rounded-full px-4 py-2 text-sm font-bold shadow-card lg:top-4 ${low ? "bg-danger text-white" : "bg-white text-navy-700"}`} role="timer" aria-live="polite">
      <Clock className="h-4 w-4" /> {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
    </div>
  );
}

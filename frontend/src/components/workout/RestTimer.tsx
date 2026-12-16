"use client";
// Floating rest countdown shown after each logged set. Vibrates and beeps at zero.
import { useEffect, useRef, useState } from "react";
import { SkipForward, Timer, X } from "lucide-react";
import { Ring } from "@/components/viz/bits";
import { useI18n } from "@/lib/i18n";

function beep() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 880; g.gain.value = 0.08;
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + 0.25);
    o.onended = () => ctx.close();
  } catch { /* audio not available */ }
}

export default function RestTimer({ seconds, upNext, onClose }: { seconds: number; upNext?: string; onClose(): void }) {
  const { t } = useI18n();
  const [total, setTotal] = useState(seconds);
  const [left, setLeft] = useState(seconds);
  const endAt = useRef(0);
  const fired = useRef(false);

  useEffect(() => {
    endAt.current = Date.now() + seconds * 1000;
    const id = setInterval(() => {
      const l = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setLeft(l);
      if (l === 0 && !fired.current) {
        fired.current = true;
        navigator.vibrate?.([200, 100, 200]);
        beep();
      }
    }, 250);
    return () => clearInterval(id);
  }, [seconds]);

  const add = (s: number) => { endAt.current += s * 1000; setTotal((x) => x + s); fired.current = false; };
  const done = left === 0;
  const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, "0");

  return (
    <div role="timer" aria-live="polite" className="animate-pop fixed inset-x-3 bottom-20 z-40 mx-auto max-w-md rounded-2xl bg-ink p-3 text-bone shadow-2xl md:bottom-6">
      <div className="flex items-center gap-3">
        <Ring value={done ? 1 : left / total} size={62} stroke={6} color={done ? "#c6f432" : "#ff6a13"}>
          <Timer className={`h-5 w-5 ${done ? "text-lime" : "text-ember"}`} aria-hidden />
        </Ring>
        <div className="min-w-0 flex-1">
          <p className="eyebrow text-white/60">{t("w.restTitle")}</p>
          <p className={`font-display text-3xl font-bold tabular-nums ${done ? "text-lime" : ""}`}>{done ? t("w.restGo") : `${mm}:${ss}`}</p>
          {upNext && <p className="truncate text-xs text-white/60">{t("w.upNext")}: {upNext}</p>}
        </div>
        {!done && (
          <button type="button" onClick={() => add(15)} className="rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold">{t("w.restAdd")}</button>
        )}
        <button type="button" onClick={onClose} aria-label={done ? t("common.close") : t("w.restSkip")} className="rounded-lg bg-white/10 p-2.5">
          {done ? <X className="h-4 w-4" aria-hidden /> : <SkipForward className="h-4 w-4" aria-hidden />}
        </button>
      </div>
    </div>
  );
}

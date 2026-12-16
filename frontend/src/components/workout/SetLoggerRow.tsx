"use client";
// One set on the gym floor. Last session's numbers appear as grey "ghost" placeholders;
// tapping ✓ with empty fields logs exactly those numbers, so a repeat set is one thumb tap.
import { useState } from "react";
import { Check, Pencil, StickyNote } from "lucide-react";
import type { SetLog } from "@/lib/tracker/types";
import { parseReps } from "@/lib/tracker/demo";
import { useI18n } from "@/lib/i18n";

const RPES = [6, 7, 8, 9, 10];

export interface SetLoggerRowProps {
  exerciseId: string;
  setNumber: number;
  ghost?: SetLog;
  targetReps: string;
  targetWeight?: number | null;
  targetRpe: number;
  bodyweight: boolean;
  logged?: SetLog;
  active: boolean;
  onLog(log: SetLog): void;
  onEdit(): void;
}

export default function SetLoggerRow(p: SetLoggerRowProps) {
  const { t, num } = useI18n();
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [rpe, setRpe] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);

  const ghostWeight = p.ghost?.actualWeight ?? p.targetWeight ?? 0;
  const ghostReps = p.ghost?.actualReps ?? parseReps(p.targetReps).max;
  const ghostRpe = p.ghost?.actualRpe ?? p.targetRpe;

  function log() {
    p.onLog({
      exerciseId: p.exerciseId,
      setNumber: p.setNumber,
      actualWeight: p.bodyweight ? 0 : weight === "" ? ghostWeight : Math.max(0, parseFloat(weight.replace(",", ".")) || 0),
      actualReps: reps === "" ? ghostReps : Math.max(0, parseInt(reps, 10) || 0),
      actualRpe: rpe ?? ghostRpe,
      ...(note.trim() ? { notes: note.trim().slice(0, 200) } : {}),
      loggedAt: new Date().toISOString(),
    });
    setWeight(""); setReps(""); setRpe(null); setNote(""); setNoteOpen(false);
  }

  if (p.logged) {
    const l = p.logged;
    return (
      <div className="animate-pop flex items-center gap-3 rounded-lg bg-mint/10 px-3 py-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-mint text-white"><Check className="h-4 w-4" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-semibold tabular-nums">
            {p.bodyweight ? t("common.bw") : `${num(l.actualWeight, 1)} ${t("common.kg")}`} × {l.actualReps}
            <span className="ml-2 rounded-full bg-white px-2 py-0.5 align-middle text-xs font-bold text-steel">RPE {num(l.actualRpe, 1)}</span>
          </p>
          {l.notes && <p className="mt-0.5 flex items-start gap-1 text-xs text-steel"><StickyNote className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />{l.notes}</p>}
        </div>
        <button type="button" onClick={p.onEdit} className="rounded-md p-2 text-steel hover:bg-white" aria-label={t("w.edit", { n: p.setNumber })}>
          <Pencil className="h-4 w-4" aria-hidden />
        </button>
      </div>
    );
  }

  const ghostText = p.ghost
    ? p.bodyweight
      ? t("w.lastBw", { r: p.ghost.actualReps, rpe: num(p.ghost.actualRpe, 1) })
      : t("w.last", { w: `${num(p.ghost.actualWeight, 1)} ${t("common.kg")}`, r: p.ghost.actualReps, rpe: num(p.ghost.actualRpe, 1) })
    : t("w.firstTime");

  return (
    <div className={`rounded-lg border px-3 py-2.5 transition ${p.active ? "border-ember bg-ember/5 shadow-[0_0_0_3px_rgba(255,106,19,.12)]" : "border-line bg-white"}`}>
      <div className="flex items-center gap-2">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-sm font-bold ${p.active ? "bg-ember text-ink" : "bg-bone text-steel"}`}>{p.setNumber}</span>
        {!p.bodyweight && (
          <label className="flex-1">
                        <div className="relative">
              <input
                aria-label={`${t("w.set")} ${p.setNumber} · ${t("w.weight")}`} inputMode="decimal" type="text" value={weight} onChange={(e) => setWeight(e.target.value)}
                placeholder={num(ghostWeight, 1)}
                className="w-full rounded-md border border-line bg-white py-2.5 pl-3 pr-8 font-display text-lg font-semibold tabular-nums placeholder:text-steel/45"
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-steel">{t("common.kg")}</span>
            </div>
          </label>
        )}
        <span className="text-steel" aria-hidden>×</span>
        <label className="flex-1">
                    <div className="relative">
            <input
              aria-label={`${t("w.set")} ${p.setNumber} · ${t("w.reps")}`} inputMode="numeric" type="text" value={reps} onChange={(e) => setReps(e.target.value.replace(/\D/g, ""))}
              placeholder={String(ghostReps)}
              className="w-full rounded-md border border-line bg-white py-2.5 pl-3 pr-12 font-display text-lg font-semibold tabular-nums placeholder:text-steel/45"
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-steel">{t("w.reps").toLowerCase()}</span>
          </div>
        </label>
        <button
          type="button" onClick={log}
          aria-label={weight === "" && reps === "" && p.ghost ? t("w.logSame", { n: p.setNumber }) : t("w.log", { n: p.setNumber })}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-md bg-ink text-bone transition active:scale-95"
        >
          <Check className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pl-10">
        <p className="text-xs text-steel/80">
          {ghostText}
          {p.ghost?.notes && <span className="block italic">{t("w.lastNote", { n: p.ghost.notes })}</span>}
        </p>
        <div className="flex items-center gap-1" role="group" aria-label={t("w.rpe")}>
          <span className="mr-1 text-[11px] font-bold text-steel" title={t("w.rpeHelp")}>RPE</span>
          {RPES.map((v) => {
            const isGhost = rpe === null && Math.round(ghostRpe) === v;
            return (
              <button
                key={v} type="button" aria-pressed={rpe === v} onClick={() => setRpe(rpe === v ? null : v)}
                className={`h-7 w-7 rounded-full text-xs font-bold transition ${rpe === v ? "bg-ink text-bone" : isGhost ? "border border-dashed border-steel/50 text-steel" : "bg-bone text-steel hover:bg-line"}`}
              >
                {v}
              </button>
            );
          })}
          <button type="button" onClick={() => setNoteOpen(!noteOpen)} aria-expanded={noteOpen} aria-label={t("w.note")} title={t("w.note")}
            className={`ml-1 grid h-7 w-7 place-items-center rounded-full transition ${note.trim() ? "bg-cobalt text-white" : noteOpen ? "bg-ink text-bone" : "bg-bone text-steel hover:bg-line"}`}>
            <StickyNote className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      </div>
      {noteOpen && (
        <div className="mt-2 pl-10">
          <input type="text" value={note} maxLength={200} autoFocus onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); log(); } }}
            aria-label={`${t("w.set")} ${p.setNumber} · ${t("w.note")}`} placeholder={t("w.notePh")}
            className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm placeholder:text-steel/50" />
          <p className="mt-1 text-right text-[11px] text-steel/70">{note.length}/200</p>
        </div>
      )}
    </div>
  );
}

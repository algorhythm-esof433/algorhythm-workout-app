"use client";
// "One-Click Gym Emergency Swap": pick a reason, get a biomechanically matched
// replacement from the verified library (POST /api/sessions/:id/pivot), approve it.
import { useState } from "react";
import { Ban, Check, Clock, HeartPulse, Info, Sparkles, X } from "lucide-react";
import MuscleMap from "@/components/viz/MuscleMap";
import { DifficultyDots, EquipmentChip, useExerciseName } from "@/components/viz/bits";
import type { Exercise, PivotReason, PivotResult } from "@/lib/tracker/types";
import { useI18n } from "@/lib/i18n";

const REASONS: { r: PivotReason; Icon: typeof Ban; tone: string }[] = [
  { r: "EQUIPMENT_TAKEN", Icon: Ban, tone: "bg-cobalt/10 text-cobalt" },
  { r: "JOINT_DISCOMFORT", Icon: HeartPulse, tone: "bg-rust/10 text-rust" },
  { r: "SHORT_ON_TIME", Icon: Clock, tone: "bg-mint/10 text-mint" },
];

export default function QuickPivotModal({ exercise, onClose, onPivot, onApply }: {
  exercise: Exercise;
  onClose(): void;
  onPivot(reason: PivotReason): Promise<PivotResult>;
  onApply(result: PivotResult, pick?: Exercise): void;
}) {
  const { t, tk } = useI18n();
  const name = useExerciseName();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PivotResult | null>(null);
  const [pick, setPick] = useState<Exercise | null>(null);
  const [why, setWhy] = useState(false);

  async function choose(r: PivotReason) {
    setBusy(true);
    const res = await onPivot(r);
    setBusy(false);
    if (res.action === "TRIM") { onApply(res); return; }
    setResult(res);
    setPick(res.to ?? null);
  }

  const picked = result?.alternatives?.find((a) => a.exercise.id === pick?.id);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="pivot-title" onClick={(e) => e.stopPropagation()}
        className="animate-pop max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-ember">{t("p.title")}</p>
            <h2 id="pivot-title" className="mt-1 font-display text-2xl font-bold">{name(exercise)}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t("common.close")} className="rounded-md p-2 text-steel hover:bg-bone"><X className="h-5 w-5" /></button>
        </div>

        {!result && (
          <>
            <p className="mt-2 text-sm text-steel">{t("p.subtitle", { name: name(exercise) })}</p>
            <div className="mt-5 grid gap-3">
              {REASONS.map(({ r, Icon, tone }) => (
                <button key={r} type="button" disabled={busy} onClick={() => choose(r)}
                  className="flex items-center gap-4 rounded-xl border border-line p-4 text-left transition hover:border-ink active:scale-[.99] disabled:opacity-50">
                  <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${tone}`}><Icon className="h-6 w-6" aria-hidden /></span>
                  <span>
                    <span className="block font-semibold">{t(`p.${r}` as "p.EQUIPMENT_TAKEN")}</span>
                    <span className="block text-sm text-steel">{t(`p.${r}.d` as "p.EQUIPMENT_TAKEN.d")}</span>
                  </span>
                </button>
              ))}
            </div>
            {busy && <p role="status" className="mt-4 text-center text-sm text-steel">{t("p.finding")}</p>}
          </>
        )}

        {result && !pick && <p role="alert" className="mt-5 rounded-lg bg-bone p-4 text-sm">{t("p.none")}</p>}

        {result && pick && (
          <div className="mt-4">
            <div className="rounded-xl bg-ink p-4 text-bone">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-lime"><Sparkles className="h-3.5 w-3.5" aria-hidden />{t("p.best")}</span>
                {picked && <span className="rounded-full bg-lime px-2.5 py-1 text-xs font-bold text-ink">{t("p.match", { n: Math.round(picked.score * 100) })}</span>}
              </div>
              <div className="mt-3 flex items-center gap-4">
                <MuscleMap dark primary={[pick.primaryMuscle]} secondary={pick.secondaryMuscles} className="h-28 w-32 shrink-0" />
                <div className="min-w-0">
                  <p className="font-display text-xl font-bold">{name(pick)}</p>
                  <div className="mt-2 flex flex-wrap gap-2"><EquipmentChip eq={pick.equipment} dark /><DifficultyDots level={pick.difficultyTier} dark /></div>
                  <ul className="mt-3 space-y-1 text-xs text-white/75">
                    <li className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-lime" />{t("p.sameMuscle", { m: tk(`m.${pick.primaryMuscle}`) })}</li>
                    {pick.movementPattern === exercise.movementPattern && <li className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-lime" />{t("p.samePattern")}</li>}
                  </ul>
                </div>
              </div>
            </div>

            {(result.alternatives?.length ?? 0) > 1 && (
              <div className="mt-4">
                <p className="text-sm font-semibold">{t("p.others")}</p>
                <div className="mt-2 grid gap-2">
                  {result.alternatives!.map((a) => (
                    <button key={a.exercise.id} type="button" aria-pressed={pick.id === a.exercise.id} onClick={() => setPick(a.exercise)}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm transition ${pick.id === a.exercise.id ? "border-ember bg-ember/5" : "border-line"}`}>
                      <span className="font-medium">{name(a.exercise)}</span>
                      <span className="flex items-center gap-2"><EquipmentChip eq={a.exercise.equipment} /><span className="w-10 text-right font-bold tabular-nums">{Math.round(a.score * 100)}%</span></span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button type="button" onClick={() => setWhy(!why)} className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-cobalt" aria-expanded={why}>
              <Info className="h-3.5 w-3.5" aria-hidden />{t("p.why")}
            </button>
            {why && <p className="mt-2 rounded-lg bg-bone p-3 text-xs text-steel">{t("p.whyText")}</p>}

            <div className="mt-5 flex gap-3">
              <button type="button" className="btn-ghost" onClick={onClose}>{t("common.cancel")}</button>
              <button type="button" className="btn-ember flex-1" onClick={() => onApply(result, pick)}>{t("p.use")}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

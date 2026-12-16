"use client";
// Live Gym-Floor Execution Tracker (FR5): log sets, weights, reps and RPE in real time,
// with a rest timer, previous-session "ghost" numbers and the Quick Pivot swap.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeftRight, CalendarDays, Check, ChevronLeft, Flame, Plus, Sparkles, Timer, Trophy } from "lucide-react";
import MuscleMap from "@/components/viz/MuscleMap";
import { DemoBadge, EquipmentChip, Ring, useExerciseName, useSessionTitle } from "@/components/viz/bits";
import SetLoggerRow from "@/components/workout/SetLoggerRow";
import RestTimer from "@/components/workout/RestTimer";
import QuickPivotModal from "@/components/workout/QuickPivotModal";
import { applySwap, completeSession, getHistory, getLastSets, getSession, pivotExercise } from "@/lib/tracker/api";
import { nextSession } from "@/lib/tracker/metrics";
import { addLocalCompleted, clearDraft, loadDraft, saveDraft } from "@/lib/tracker/store";
import { avgRpe, bestE1rm, localAdaptationNote, volumeOf } from "@/lib/tracker/metrics";
import type { Exercise, PivotReason, PivotResult, PlannedExercise, SetLog, Source, WorkoutSessionDetail } from "@/lib/tracker/types";
import { useI18n } from "@/lib/i18n";
import { adaptationNote } from "@/lib/ai";

interface Summary {
  durationMin: number; sets: number; volume: number; rpe: number;
  prs: { name: string; value: number }[]; note: string | null; saving: boolean; source: Source | null;
}

const fmtClock = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(sec).padStart(2, "0")}`;
};

export default function WorkoutPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { t, num, date, lang } = useI18n();
  const exName = useExerciseName();
  const sessionTitle = useSessionTitle();

  const [session, setSession] = useState<WorkoutSessionDetail | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [plan, setPlan] = useState<PlannedExercise[]>([]);
  const [logs, setLogs] = useState<SetLog[]>([]);
  const [lastSets, setLastSets] = useState<Record<string, SetLog[]>>({});
  const [startedAt, setStartedAt] = useState<string>(() => new Date().toISOString());
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState<string | null>(null);
  const [rest, setRest] = useState<{ seconds: number; upNext?: string; key: number } | null>(null);
  const [pivotFor, setPivotFor] = useState<PlannedExercise | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const restKey = useRef(0);

  // load session + last sets, restore an unfinished draft
  useEffect(() => {
    let alive = true;
    (async () => {
      // /dashboard/workout/next (the "Train" menu item): open the next workout that is not done yet
      if (id === "next") {
        const h = await getHistory(1);
        const next = h.source === "demo" ? "1" : nextSession(h.data)?.id;
        if (alive) router.replace(next ? `/dashboard/workout/${next}` : "/dashboard/calendar");
        return;
      }
      const s = await getSession(id);
      if (!alive) return;
      const draft = loadDraft(id);
      const pl = draft?.plannedExercises ?? s.data.plannedExercises;
      setSession(s.data); setSource(s.source); setPlan(pl);
      if (draft) { setLogs(draft.logs); setStartedAt(draft.startedAt); }
      const ls = await getLastSets(pl.map((p) => p.exerciseId), id);
      if (alive) setLastSets(ls.data);
    })();
    return () => { alive = false; };
  }, [id, router]);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    if (session && !summary) saveDraft(id, { startedAt, logs, plannedExercises: plan });
  }, [id, session, startedAt, logs, plan, summary]);

  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(h);
  }, [toast]);

  const logFor = useCallback((exId: string, n: number) => logs.find((l) => l.exerciseId === exId && l.setNumber === n), [logs]);
  const doneCount = (p: PlannedExercise) => logs.filter((l) => l.exerciseId === p.exerciseId && l.setNumber <= p.targetSets).length;
  const totalSets = plan.reduce((s, p) => s + p.targetSets, 0);
  const doneSets = plan.reduce((s, p) => s + doneCount(p), 0);
  const volume = volumeOf(logs);
  const elapsed = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  const current = useMemo(() => plan.find((p) => doneCount(p) < p.targetSets) ?? null, [plan, logs]); // eslint-disable-line react-hooks/exhaustive-deps
  const openId = open ?? current?.id ?? plan[0]?.id ?? null;

  function onLog(p: PlannedExercise, log: SetLog) {
    const next = [...logs.filter((l) => !(l.exerciseId === log.exerciseId && l.setNumber === log.setNumber)), log];
    setLogs(next);
    const left = plan.reduce((s, x) => s + x.targetSets, 0) - plan.reduce((s, x) => s + next.filter((l) => l.exerciseId === x.exerciseId && l.setNumber <= x.targetSets).length, 0);
    if (left === 0) { setRest(null); return; }
    const nextSetHere = next.filter((l) => l.exerciseId === p.exerciseId).length < p.targetSets;
    const nextEx = nextSetHere ? p : plan.find((x) => next.filter((l) => l.exerciseId === x.exerciseId).length < x.targetSets);
    if (!nextSetHere && nextEx) setOpen(nextEx.id);
    const setNo = nextEx ? next.filter((l) => l.exerciseId === nextEx.exerciseId).length + 1 : 0;
    setRest({ seconds: p.restSeconds, upNext: nextEx ? `${exName(nextEx.exercise)} · ${t("w.set")} ${setNo}` : undefined, key: ++restKey.current });
  }

  function addSet(p: PlannedExercise) {
    setPlan(plan.map((x) => (x.id === p.id ? { ...x, targetSets: x.targetSets + 1 } : x)));
  }

  async function runPivot(p: PlannedExercise, reason: PivotReason): Promise<PivotResult> {
    const r = await pivotExercise(id, p.id, p.exercise, plan.map((x) => x.exerciseId), reason);
    return r.data;
  }

  async function applyPivot(p: PlannedExercise, result: PivotResult, pick?: Exercise) {
    setPivotFor(null);
    if (result.action === "TRIM") {
      setPlan(plan.map((x) => doneCount(x) > 0 ? x : { ...x, targetSets: Math.max(2, x.targetSets - 1), restSeconds: Math.min(x.restSeconds, 60), coachNote: "TRIM" }));
      setToast(t("p.trimmed"));
      return;
    }
    if (!pick) return;
    setPlan(plan.map((x) => (x.id === p.id ? { ...x, exercise: pick, exerciseId: pick.id, targetWeight: null, coachNote: "SWAP" } : x)));
    void applySwap(id, p.id, pick.id); // keep the swap in the database (no-op in demo mode)
    const ls = await getLastSets([pick.id], id);
    setLastSets((prev) => ({ ...prev, ...ls.data }));
  }

  async function finish() {
    setRest(null);
    const durationMin = Math.max(1, Math.round(elapsed / 60));
    const prs = plan
      .map((p) => {
        const mine = bestE1rm(logs.filter((l) => l.exerciseId === p.exerciseId));
        const before = bestE1rm(lastSets[p.exerciseId] ?? []);
        return mine > 0 && before > 0 && mine > before ? { name: exName(p.exercise), value: mine } : null;
      })
      .filter(Boolean) as { name: string; value: number }[];
    setSummary({ durationMin, sets: logs.length, volume, rpe: avgRpe(logs), prs, note: null, saving: true, source: null });
    const res = await completeSession(id, logs);
    if (res.source === "demo") {
      addLocalCompleted({ id, title: session!.title, scheduledDate: session!.scheduledDate, status: "COMPLETED", completedAt: new Date().toISOString(), logs });
    }
    clearDraft(id);
    setSummary((s) => s && { ...s, saving: false, source: res.source, note: res.data.adaptationNotes ?? localAdaptationNote(logs, lang) });
  }

  if (!session) {
    return <div className="space-y-4" aria-busy="true"><div className="h-40 animate-pulse rounded-2xl bg-ink/90" /><div className="h-24 animate-pulse rounded-xl bg-white" /><div className="h-24 animate-pulse rounded-xl bg-white" /></div>;
  }

  return (
    <div className="mx-auto max-w-3xl pb-28">
      {/* hero */}
      <section className="relative overflow-hidden rounded-2xl bg-ink p-5 text-bone md:p-7">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-ember/25 blur-3xl" aria-hidden />
        <div className="relative flex items-center justify-between gap-3">
          <Link href="/dashboard/calendar" className="inline-flex items-center gap-1 text-sm text-white/70 hover:text-white"><ChevronLeft className="h-4 w-4" />{t("w.backToCalendar")}</Link>
          <DemoBadge source={source} />
        </div>
        <div className="relative mt-4 flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="eyebrow text-ember">{t("w.eyebrow")} · {date(session.scheduledDate, { weekday: "long", day: "numeric", month: "long" })}</p>
            <h1 className="mt-1 font-display text-3xl font-bold md:text-4xl">{sessionTitle(session.title)}</h1>
            {adaptationNote(session.adaptationNotes, t) && (
              <p className="mt-2 inline-flex items-start gap-1.5 rounded-lg bg-ember/15 px-2.5 py-1.5 text-xs text-white/90">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ember" aria-hidden />{adaptationNote(session.adaptationNotes, t)}
              </p>
            )}
          </div>
          <Ring value={totalSets ? doneSets / totalSets : 0} size={84} stroke={8}>
            <span className="text-center font-display text-lg font-bold leading-none tabular-nums">{doneSets}<span className="block text-[10px] font-medium text-white/60">/ {totalSets}</span></span>
          </Ring>
        </div>
        <dl className="relative mt-5 grid grid-cols-3 gap-2">
          {[
            { Icon: Timer, label: t("w.elapsed"), value: fmtClock(elapsed) },
            { Icon: Flame, label: t("w.volume"), value: `${num(volume)} ${t("common.kg")}` },
            { Icon: Check, label: t("s.sets"), value: `${doneSets}/${totalSets}` },
          ].map(({ Icon, label, value }) => (
            <div key={label} className="rounded-xl bg-white/[.06] p-3">
              <dt className="flex items-center gap-1.5 text-[11px] text-white/60"><Icon className="h-3.5 w-3.5" aria-hidden />{label}</dt>
              <dd className="mt-1 font-display text-lg font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {/* exercise strip */}
        <ol className="relative mt-4 flex gap-1.5" aria-label={t("w.exerciseOf", { i: plan.findIndex((p) => p.id === current?.id) + 1, n: plan.length })}>
          {plan.map((p) => {
            const d = doneCount(p), full = d >= p.targetSets;
            return (
              <li key={p.id} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                <span className={`block h-full rounded-full ${full ? "bg-lime" : "bg-ember"}`} style={{ width: `${(d / p.targetSets) * 100}%` }} />
              </li>
            );
          })}
        </ol>
      </section>

      {toast && <p role="status" className="animate-pop mt-4 rounded-xl border border-mint/30 bg-mint/10 px-4 py-3 text-sm font-medium text-mint">{toast}</p>}

      {/* exercises */}
      <div className="mt-5 space-y-3">
        {plan.map((p, i) => {
          const d = doneCount(p), full = d >= p.targetSets, isOpen = openId === p.id;
          const bodyweight = p.exercise.equipment === "BODYWEIGHT";
          const prev = lastSets[p.exerciseId] ?? [];
          return (
            <section key={p.id} className={`card overflow-hidden transition ${isOpen ? "shadow-lg shadow-ink/5" : ""}`}>
              <div className="flex items-center gap-3 p-3 md:p-4">
                <button type="button" onClick={() => setOpen(isOpen ? "__none" : p.id)} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <div className={`relative grid h-16 w-16 shrink-0 place-items-center rounded-xl ${full ? "bg-mint/10" : "bg-bone"}`}>
                    <MuscleMap primary={[p.exercise.primaryMuscle]} secondary={p.exercise.secondaryMuscles} className="h-14 w-16" />
                    <span className={`absolute -left-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold ${full ? "bg-mint text-white" : "bg-ink text-bone"}`}>
                      {full ? <Check className="h-3.5 w-3.5" /> : i + 1}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-lg font-bold">{exName(p.exercise)}</h2>
                    <p className="text-sm text-steel">{t("w.target", { sets: p.targetSets, reps: p.targetReps, rpe: num(p.targetRpe, 1) })}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <EquipmentChip eq={p.exercise.equipment} />
                      <span className="inline-flex items-center gap-1 rounded-full bg-bone px-2.5 py-1 text-xs"><Timer className="h-3 w-3" aria-hidden />{t("w.rest", { s: p.restSeconds })}</span>
                      {p.coachNote && <span className="rounded-full bg-ember/15 px-2.5 py-1 text-xs font-semibold text-rust">{p.coachNote === "TRIM" ? t("p.SHORT_ON_TIME") : t("w.swapped")}</span>}
                    </div>
                  </div>
                </button>
                <div className="flex flex-col items-end gap-2">
                  <span className="font-display text-sm font-bold tabular-nums text-steel">{d}/{p.targetSets}</span>
                  <button type="button" onClick={() => setPivotFor(p)} disabled={d > 0}
                    className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1.5 text-xs font-semibold transition hover:border-ink disabled:opacity-35"
                    aria-label={`${t("w.swap")}: ${exName(p.exercise)}`}>
                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden />{t("w.swap")}
                  </button>
                </div>
              </div>
              {isOpen && (
                <div className="space-y-2 border-t border-line bg-bone/40 p-3 md:p-4">
                  {Array.from({ length: p.targetSets }, (_, k) => k + 1).map((n) => {
                    const logged = logFor(p.exerciseId, n);
                    const firstOpen = !logged && Array.from({ length: n - 1 }, (_, j) => j + 1).every((m) => logFor(p.exerciseId, m));
                    return (
                      <SetLoggerRow
                        key={`${p.exerciseId}-${n}`}
                        exerciseId={p.exerciseId} setNumber={n}
                        ghost={prev.find((l) => l.setNumber === n) ?? prev[prev.length - 1]}
                        targetReps={p.targetReps} targetRpe={p.targetRpe}
                        targetWeight={p.targetWeight ?? logFor(p.exerciseId, n - 1)?.actualWeight /* first time: carry the previous set forward */}
                        bodyweight={bodyweight} logged={logged} active={firstOpen && current?.id === p.id}
                        onLog={(l) => onLog(p, l)}
                        onEdit={() => setLogs(logs.filter((l) => !(l.exerciseId === p.exerciseId && l.setNumber === n)))}
                      />
                    );
                  })}
                  <button type="button" onClick={() => addSet(p)} className="inline-flex items-center gap-1.5 rounded-md px-2 py-2 text-sm font-semibold text-cobalt">
                    <Plus className="h-4 w-4" aria-hidden />{t("w.addSet")}
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </div>

      <div className="mt-6 rounded-2xl border border-line bg-white p-4 text-center">
        <p className="text-sm text-steel">{doneSets >= totalSets ? t("w.allDone") : t("w.left", { n: totalSets - doneSets })}</p>
        <button type="button" onClick={finish} disabled={logs.length === 0} className="btn-ember mt-3 w-full py-4 text-base">
          <Trophy className="h-5 w-5" aria-hidden />{t("w.finish")}
        </button>
        <p className="mt-3 text-[11px] text-steel/80">{t("w.rpeHelp")}</p>
      </div>

      {rest && <RestTimer key={rest.key} seconds={rest.seconds} upNext={rest.upNext} onClose={() => setRest(null)} />}

      {pivotFor && (
        <QuickPivotModal
          exercise={pivotFor.exercise}
          onClose={() => setPivotFor(null)}
          onPivot={(r) => runPivot(pivotFor, r)}
          onApply={(res, pick) => applyPivot(pivotFor, res, pick)}
        />
      )}

      {summary && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/70 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="sum-title" className="animate-pop w-full max-w-md overflow-hidden rounded-2xl bg-white">
            <div className="relative bg-ink p-6 text-center text-bone">
              <div className="pointer-events-none absolute inset-x-0 -top-10 mx-auto h-40 w-40 rounded-full bg-lime/30 blur-3xl" aria-hidden />
              <Trophy className="relative mx-auto h-12 w-12 text-lime" aria-hidden />
              <h2 id="sum-title" className="relative mt-3 font-display text-3xl font-bold">{t("s.title")}</h2>
              <p className="relative mt-1 text-sm text-white/70">{sessionTitle(session.title)}</p>
            </div>
            <div className="grid grid-cols-2 gap-px bg-line">
              {[
                [t("s.duration"), `${summary.durationMin} ${t("common.min")}`],
                [t("s.sets"), String(summary.sets)],
                [t("s.volume"), `${num(summary.volume)} ${t("common.kg")}`],
                [t("s.avgRpe"), num(summary.rpe, 1)],
              ].map(([l, v]) => (
                <div key={l} className="bg-white p-4 text-center">
                  <p className="text-xs text-steel">{l}</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums">{v}</p>
                </div>
              ))}
            </div>
            <div className="space-y-4 p-5">
              {summary.prs.length > 0 && (
                <div>
                  <p className="eyebrow text-ember">{t("s.prs")}</p>
                  <ul className="mt-2 space-y-1.5">
                    {summary.prs.map((pr) => (
                      <li key={pr.name} className="flex items-center justify-between rounded-lg bg-ember/10 px-3 py-2 text-sm">
                        <span className="flex items-center gap-2 font-semibold"><Trophy className="h-4 w-4 text-ember" aria-hidden />{pr.name}</span>
                        <span className="tabular-nums text-steel">{t("s.pr", { v: num(pr.value, 1) })}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="rounded-lg bg-bone p-3">
                <p className="eyebrow text-steel">{t("s.coach")}</p>
                <p className="mt-1 text-sm">{summary.saving ? t("s.saving") : summary.note ?? t("s.noNote")}</p>
              </div>
              {summary.source === "demo" && <p className="text-center text-xs text-steel">{t("s.savedDemo")}</p>}
              <div className="flex flex-col gap-2 sm:flex-row">
                <Link href="/dashboard/calendar" className="btn-ghost flex-1"><CalendarDays className="h-4 w-4" aria-hidden />{t("s.toCalendar")}</Link>
                <Link href="/dashboard/analytics" className="btn flex-1">{t("s.toProgress")}</Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

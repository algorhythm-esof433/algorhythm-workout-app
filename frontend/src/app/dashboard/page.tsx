"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Dumbbell, Flame, Timer, Trophy } from "lucide-react";
import AdaptationBanner from "@/components/ai/AdaptationBanner";
import MuscleMap from "@/components/viz/MuscleMap";
import { Ring, useSessionTitle } from "@/components/viz/bits";
import { getHistory, getSession } from "@/lib/tracker/api";
import { mondayOf } from "@/lib/tracker/demo";
import { nextSession, streak } from "@/lib/tracker/metrics";
import type { HistorySession, WorkoutSessionDetail } from "@/lib/tracker/types";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/authContext";
import { firstName, ProfileCard } from "@/components/profile";
import { approveProposal, dismissProposal, getProposals, proposalRule, proposalText, type Proposal } from "@/lib/ai";

export default function Home() {
  const { t, date, num } = useI18n();
  const { user } = useAuth();
  const sessionTitle = useSessionTitle();
  // FR6: suggestions from the feedback loop (GET /api/ai/check), one at a time
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [history, setHistory] = useState<HistorySession[] | null>(null);
  const [nextDetail, setNextDetail] = useState<WorkoutSessionDetail | null>(null);

  useEffect(() => {
    let alive = true;
    getProposals().then((p) => { if (alive) setProposals(p); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  async function resolve(p: Proposal, approve: boolean) {
    setBusy(true);
    try {
      if (approve) {
        const r = await approveProposal(p.id);
        setDone(t("ai.applied", { n: r.sessionsUpdated }));
        setReload((x) => x + 1); // the next workout may have fewer sets now
      } else {
        await dismissProposal(p.id);
        setDone(t("ai.dismissed"));
      }
      setProposals((list) => list.filter((x) => x.id !== p.id));
    } catch {
      setDone(t("ai.failed"));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let alive = true;
    getHistory(8).then(async (r) => {
      if (!alive) return;
      setHistory(r.data);
      const next = nextSession(r.data);
      if (next) { const d = await getSession(next.id); if (alive) setNextDetail(d.data); }
    });
    return () => { alive = false; };
  }, [reload]);

  const info = useMemo(() => {
    if (!history) return null;
    const monday = mondayOf(); monday.setHours(0, 0, 0, 0);
    const thisWeek = history.filter((s) => new Date(s.scheduledDate) >= monday);
    const next = nextSession(history);
    return {
      doneThisWeek: thisWeek.filter((s) => s.status === "COMPLETED").length,
      plannedThisWeek: thisWeek.length,
      streak: streak(history),
      next,
      nextDetail: next && nextDetail?.id === next.id ? nextDetail : null,
    };
  }, [history, nextDetail]);

  const muscles = info?.nextDetail ? [...new Set(info.nextDetail.plannedExercises.map((p) => p.exercise.primaryMuscle))] : [];
  const minutes = info?.nextDetail ? Math.round(info.nextDetail.plannedExercises.reduce((s, p) => s + p.targetSets * (p.restSeconds + 45), 0) / 60) : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <p className="eyebrow text-ember">{t("h.title")}</p>
        <h1 className="font-display text-3xl font-bold">{user && firstName(user) ? t("h.helloName", { name: firstName(user) }) : t("h.hello")}</h1>
        {user && firstName(user) && <p className="mt-1 text-steel">{t("h.hello")}</p>}
      </div>
      {user && <ProfileCard user={user} />}
      {proposals[0] && (
        <AdaptationBanner message={proposalText(proposals[0], t, num)} why={proposalRule(proposals[0], t, num)} busy={busy}
          onApprove={() => resolve(proposals[0]!, true)} onDismiss={() => resolve(proposals[0]!, false)} />
      )}
      {done && <p role="status" className="text-sm text-steel">{done}</p>}

      {info?.next && info.nextDetail && (
        <section className="relative overflow-hidden rounded-2xl bg-ink p-5 text-bone md:p-6">
          <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-ember/25 blur-3xl" aria-hidden />
          <div className="relative flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <p className="eyebrow text-ember">{t("h.today")} · {date(info.next.scheduledDate, { weekday: "long", day: "numeric", month: "short" })}</p>
              <h2 className="mt-1 font-display text-3xl font-bold">{sessionTitle(info.next.title)}</h2>
              <p className="mt-2 flex flex-wrap gap-3 text-sm text-white/70">
                <span className="inline-flex items-center gap-1.5"><Dumbbell className="h-4 w-4" />{t("h.exercises", { n: info.nextDetail.plannedExercises.length })}</span>
                <span className="inline-flex items-center gap-1.5"><Timer className="h-4 w-4" />~{minutes} {t("common.min")}</span>
              </p>
              <Link href={`/dashboard/workout/${info.next.id}`} className="btn-ember mt-5">{t("h.start")}<ArrowRight className="h-4 w-4" /></Link>
            </div>
            <MuscleMap dark primary={muscles} className="h-28 w-24 shrink-0 sm:h-36 sm:w-40" />
          </div>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="card flex items-center gap-3 p-4">
          <Ring value={info ? info.doneThisWeek / Math.max(1, info.plannedThisWeek) : 0} size={56} stroke={6} track="#eceee9">
            <Flame className="h-4 w-4 text-ember" />
          </Ring>
          <div><p className="font-display text-2xl font-bold">{info ? `${info.doneThisWeek}/${info.plannedThisWeek}` : "–"}</p><p className="text-xs text-steel">{t("h.weekDone")}</p></div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-ember/10"><Trophy className="h-5 w-5 text-ember" /></span>
          <div><p className="font-display text-2xl font-bold">{info ? info.streak : "–"} <span className="text-sm font-medium text-steel">{t("h.streakUnit")}</span></p><p className="text-xs text-steel">{t("h.streak")}</p></div>
        </div>
      </div>
    </div>
  );
}

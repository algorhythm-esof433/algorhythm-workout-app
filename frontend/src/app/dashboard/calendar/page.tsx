"use client";
// Workout calendar (FR4): the generated multi-week plan, browsed week by week or as a month.
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Dumbbell, Sparkles } from "lucide-react";
import DragDropCalendar, { at, iso, weekOf } from "@/components/calendar/DragDropCalendar";
import { DemoBadge } from "@/components/viz/bits";
import { api } from "@/lib/apiClient";
import { useI18n } from "@/lib/i18n";
import type { Session } from "@/types";

type Raw = { id: string; title: string; scheduledDate: string; status: Session["status"] };
type View = "week" | "month";
const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

const mondayOf = (d: Date) => { const m = new Date(d); m.setHours(12, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; };
const focusOf = (title: string): Session["focus"] => {
  const s = title.toLowerCase();
  return /lower|leg|squat/.test(s) ? "lower" : /upper/.test(s) ? "upper" : /push/.test(s) ? "push" : /pull/.test(s) ? "pull" : "full";
};
/** The days a view shows: one week, or whole weeks covering the month of `anchor`. */
function rangeOf(view: View, anchor: Date) {
  if (view === "week") return weekOf(mondayOf(anchor));
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1, 12);
  const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0, 12);
  const start = mondayOf(first);
  const weeks = Math.floor(Math.round((last.getTime() - start.getTime()) / 86_400_000) / 7) + 1;
  return Array.from({ length: weeks }, (_, w) => { const d = new Date(start); d.setDate(d.getDate() + 7 * w); return weekOf(d); }).flat();
}
// Demo plan (ids 1–3 match lib/tracker/demo.ts) on the current week only.
function demoSessions(days: string[]): Session[] {
  const week = weekOf(mondayOf(new Date()));
  const all: Session[] = [
    { id: "1", title: "Upper Body A", focus: "upper", date: week[0], status: "SCHEDULED" },
    { id: "2", title: "Lower Body A", focus: "lower", date: week[2], status: "SCHEDULED" },
    { id: "3", title: "Upper Body B", focus: "upper", date: week[4], status: "SCHEDULED" },
  ];
  return all.filter((s) => days.includes(s.date));
}

export default function CalendarPage() {
  const { t, locale } = useI18n();
  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState(() => new Date());
  const days = useMemo(() => rangeOf(view, anchor), [view, anchor]);
  const [s, setS] = useState<Session[] | null>(null);
  const [real, setReal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // GET /api/sessions/calendar?start=&end=  -> { sessions: [{ id, title, scheduledDate, status }] }
  const load = useCallback(async () => {
    setS(null);
    if (DEMO) { setReal(false); setS(demoSessions(days)); return; }
    try {
      const r = await api<{ sessions: Raw[] }>(`/api/sessions/calendar?start=${days[0]}&end=${days[days.length - 1]}`);
      setReal(true); setErr("");
      setS(r.sessions.map((x) => ({ id: x.id, title: x.title, focus: focusOf(x.title), date: x.scheduledDate.slice(0, 10), status: x.status })));
    } catch {
      setReal(false); setS(demoSessions(days));
    }
  }, [days]);

  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect -- data fetch when the range changes

  async function generate() {
    setBusy(true); setErr("");
    try { await api("/api/plans/generate", { method: "POST" }); setAnchor(new Date()); await load(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  function step(dir: -1 | 1) {
    const d = new Date(anchor);
    if (view === "week") d.setDate(d.getDate() + 7 * dir);
    else { d.setDate(1); d.setMonth(d.getMonth() + dir); }
    setAnchor(d);
  }

  const first = at(days[0]), lastDay = at(days[days.length - 1]);
  const label = view === "month"
    ? anchor.toLocaleDateString(locale, { month: "long", year: "numeric" })
    : `${first.toLocaleDateString(locale, { day: "numeric", month: "short" })} – ${lastDay.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}`;
  const isNow = days.includes(iso(new Date())) && (view === "week" || anchor.getMonth() === new Date().getMonth());
  const done = s?.filter((x) => x.status === "COMPLETED").length ?? 0;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-ember">{t("c.heading")}</p>
          <h1 className="mt-1 font-display text-3xl font-bold capitalize">{label}</h1>
          {s && s.length > 0 && <p className="mt-1 text-sm text-steel">{t("c.summary", { n: s.length, d: done })}</p>}
        </div>
        <DemoBadge source={s === null ? null : real ? "api" : "demo"} />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => step(-1)} className="grid h-10 w-10 place-items-center rounded-lg border border-line bg-white hover:border-ink/30" aria-label={t("c.prev")}><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" onClick={() => setAnchor(new Date())} disabled={isNow} className="h-10 rounded-lg border border-line bg-white px-3 text-sm font-semibold hover:border-ink/30 disabled:opacity-50">{t("c.today")}</button>
          <button type="button" onClick={() => step(1)} className="grid h-10 w-10 place-items-center rounded-lg border border-line bg-white hover:border-ink/30" aria-label={t("c.next")}><ChevronRight className="h-4 w-4" /></button>
        </div>
        <div role="group" aria-label={t("c.view")} className="flex rounded-lg border border-line bg-white p-1">
          {(["week", "month"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition ${view === v ? "bg-ink text-bone" : "text-steel hover:text-ink"}`}>
              {v === "week" ? <Dumbbell className="h-3.5 w-3.5" aria-hidden /> : <CalendarDays className="h-3.5 w-3.5" aria-hidden />}{t(v === "week" ? "c.week" : "c.month")}
            </button>
          ))}
        </div>
      </div>

      {err && <p role="alert" className="mb-4 text-sm text-rust">{err}</p>}
      {s !== null ? (
        <>
          {real && s.length === 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line bg-white p-4">
              <p className="text-sm text-steel">{t("c.rangeEmpty")}</p>
              <button className="btn" disabled={busy} onClick={generate}><Sparkles className="h-4 w-4" aria-hidden />{busy ? t("c.generating") : t("c.generate")}</button>
            </div>
          )}
          <DragDropCalendar key={view + days[0] + s.map((x) => x.id + x.date).join()} initial={s} days={days} demo={!real}
            mode={view} month={view === "month" ? anchor.getMonth() : undefined} />
        </>
      ) : (
        <div className={`grid gap-2 ${view === "week" ? "md:grid-cols-7" : "grid-cols-7"}`} aria-label={t("c.loading")}>
          {days.map((d) => <div key={d} className={`animate-pulse rounded-xl bg-white ${view === "week" ? "h-24 md:h-56" : "h-16 sm:h-24"}`} />)}
        </div>
      )}
    </div>
  );
}

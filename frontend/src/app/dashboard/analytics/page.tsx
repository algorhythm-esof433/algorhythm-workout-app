"use client";
// Progress Analytics (FR7): weekly volume load, adherence, body weight + BMI,
// strength trend, muscle balance and workout history.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Area, AreaChart, Bar, CartesianGrid, Cell, ComposedChart, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Activity, CalendarCheck, Dumbbell, Flame, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import MuscleMap from "@/components/viz/MuscleMap";
import BmiCard from "@/components/analytics/BmiCard";
import { DemoBadge, Ring, useExerciseName, useSessionTitle } from "@/components/viz/bits";
import { getBodyMetrics, getExercises, getHistory } from "@/lib/tracker/api";
import { byId } from "@/lib/tracker/catalog";
import { mondayOf } from "@/lib/tracker/demo";
import { adherence, avgRpe, e1rmTrend, setsPerMuscle, streak, volumeOf, weeklyVolume } from "@/lib/tracker/metrics";
import { MUSCLES, type HistorySession, type MetricsResponse, type Muscle, type Source } from "@/lib/tracker/types";
import { useI18n } from "@/lib/i18n";

const EMBER = "#ff6a13", INK = "#15181c", LIME = "#c6f432", STEEL = "#5b636b", LINE = "#d9dcd5", RUST = "#c2410c";
const LIFTS = ["ex-bench", "ex-squat", "ex-rdl", "ex-row", "ex-incline-db", "ex-legpress"]; // demo data

/** With real data: the loaded exercises the user logged most often (weighted ones first), at most 6. */
function liftsFrom(history: HistorySession[]) {
  const count = new Map<string, number>();
  for (const s of history) for (const l of s.logs) if (byId(l.exerciseId)) count.set(l.exerciseId, (count.get(l.exerciseId) ?? 0) + (l.actualWeight > 0 ? 10 : 1));
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => id);
}
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function Card({ title, hint, icon, children, className = "" }: { title: string; hint?: string; icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      <h2 className="flex items-center gap-2 font-display text-lg font-bold">{icon}{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-steel">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function AnalyticsPage() {
  const { t, tk, num, date } = useI18n();
  const exName = useExerciseName();
  const sessionTitle = useSessionTitle();
  const [history, setHistory] = useState<HistorySession[] | null>(null);
  const [body, setBody] = useState<MetricsResponse | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [liftPick, setLift] = useState<string | null>(null);

  useEffect(() => {
    // the library is loaded first so byId() knows the real exercise ids
    Promise.all([getHistory(8), getBodyMetrics(), getExercises()]).then(([h, m]) => {
      setHistory(h.data); setBody(m.data);
      setSource(h.source === "demo" || m.source === "demo" ? "demo" : "api");
    });
  }, []);

  const d = useMemo(() => {
    if (!history || !body) return null;
    const weeks = weeklyVolume(history, 8);
    const cur = weeks[weeks.length - 1], prev = weeks[weeks.length - 2], prev2 = weeks[weeks.length - 3];
    const useCurrent = cur.volume > 0;
    const shown = useCurrent ? cur : prev, compare = useCurrent ? prev : prev2;
    const delta = compare?.volume ? (shown.volume - compare.volume) / compare.volume : null; // null: nothing to compare with yet
    const adh = adherence(history);
    const perMuscle = setsPerMuscle(history, 4);
    const maxSets = Math.max(1, ...Object.values(perMuscle).map((v) => v ?? 0));
    const metrics = [...body.metrics].sort((a, b) => +new Date(a.recordedAt) - +new Date(b.recordedAt));
    const lastW = metrics[metrics.length - 1]?.weightKg ?? 0, firstW = metrics[0]?.weightKg ?? lastW;

    // heatmap: 8 weeks × 7 days ending this Sunday
    const start = mondayOf(); start.setDate(start.getDate() - 7 * 7);
    const byDay = new Map<string, HistorySession["status"] | "MISSED">();
    const today = new Date(); today.setHours(0, 0, 0, 0);
    for (const s of history) {
      const k = dayKey(new Date(s.completedAt ?? s.scheduledDate));
      const st = s.status === "COMPLETED" ? "COMPLETED" : s.status === "SKIPPED" || new Date(s.scheduledDate) < today ? "MISSED" : "SCHEDULED";
      if (byDay.get(k) !== "COMPLETED") byDay.set(k, st);
    }
    const heat = Array.from({ length: 8 }, (_, w) => Array.from({ length: 7 }, (_, dd) => {
      const x = new Date(start); x.setDate(x.getDate() + w * 7 + dd);
      return { key: dayKey(x), date: x, status: byDay.get(dayKey(x)) ?? null, future: x > new Date() };
    }));

    const recent = [...history]
      .filter((s) => s.status === "COMPLETED" || s.status === "SKIPPED" || new Date(s.scheduledDate) < today)
      .sort((a, b) => +new Date(b.completedAt ?? b.scheduledDate) - +new Date(a.completedAt ?? a.scheduledDate))
      .slice(0, 6);

    return {
      weeks, maxVolume: Math.max(0, ...weeks.map((w) => w.volume)), shown, delta, useCurrent, adh, streak: streak(history), perMuscle, maxSets, metrics, lastW, firstW, heat, recent,
      heightCm: body.heightCm,
    };
  }, [history, body]);

  const lifts = useMemo(() => (source === "api" && history ? liftsFrom(history) : LIFTS), [source, history]);
  const lift = liftPick && lifts.includes(liftPick) ? liftPick : lifts[0];
  const trend = useMemo(() => (history && lift ? e1rmTrend(history, lift, 8) : []), [history, lift]);

  if (!d) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-10 w-48 animate-pulse rounded bg-line" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-white" />)}</div>
        <div className="h-72 animate-pulse rounded-xl bg-white" />
      </div>
    );
  }

  const weekLabel = (iso: string) => date(iso, { day: "numeric", month: "short" });
  const tooltipStyle = { borderRadius: 10, border: `1px solid ${LINE}`, fontSize: 12 };
  const muscleRows = MUSCLES.map((m) => ({ m, v: d.perMuscle[m] ?? 0 })).sort((a, b) => b.v - a.v);
  const heatScale = Object.fromEntries(MUSCLES.map((m) => [m, (d.perMuscle[m] ?? 0) / d.maxSets])) as Partial<Record<Muscle, number>>;
  const pie = [
    { name: t("a.completed"), value: d.adh.completed, color: EMBER },
    { name: t("a.missed"), value: d.adh.missed, color: RUST },
    { name: t("a.upcoming"), value: d.adh.upcoming, color: LINE },
  ];
  const wDelta = d.lastW - d.firstW;
  const weekdays = Array.from({ length: 7 }, (_, i) => { const x = mondayOf(); x.setDate(x.getDate() + i); return date(x.toISOString(), { weekday: "narrow" }); });

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-ember">{t("nav.progress")}</p>
          <h1 className="font-display text-3xl font-bold md:text-4xl">{t("a.title")}</h1>
          <p className="text-sm text-steel">{t("a.subtitle")}</p>
        </div>
        <DemoBadge source={source} />
      </header>

      {/* KPI tiles */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="relative overflow-hidden rounded-xl bg-ink p-4 text-bone">
          <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-ember/30 blur-2xl" aria-hidden />
          <p className="relative flex items-center gap-1.5 text-xs text-white/70"><Flame className="h-3.5 w-3.5 text-ember" />{d.useCurrent ? t("a.kpiVolume") : t("a.volumeTitle")}</p>
          <p className="relative mt-2 font-display text-2xl font-bold tabular-nums md:text-3xl">{num(d.shown.volume)}<span className="ml-1 text-sm font-medium text-white/60">{t("common.kg")}</span></p>
          {d.delta === null ? (
            <p className="relative mt-1 text-xs font-semibold text-white/60">{t("a.firstWeek")}</p>
          ) : (
            <p className={`relative mt-1 flex items-center gap-1 text-xs font-semibold ${d.delta >= 0 ? "text-lime" : "text-ember"}`}>
              {d.delta >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
              {t("a.vsLast", { p: `${d.delta >= 0 ? "+" : ""}${num(d.delta * 100, 0)}%` })}
            </p>
          )}
        </div>
        <div className="card flex items-center gap-3 p-4">
          <Ring value={d.adh.rate} size={64} stroke={7} track="#eceee9">
            <span className="font-display text-sm font-bold tabular-nums">{num(d.adh.rate * 100)}%</span>
          </Ring>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs text-steel"><CalendarCheck className="h-3.5 w-3.5" />{t("a.kpiAdherence")}</p>
            <p className="mt-1 text-xs text-steel">{t("a.kpiAdherenceSub", { c: d.adh.completed, t: d.adh.completed + d.adh.missed })}</p>
          </div>
        </div>
        <div className="card p-4">
          <p className="flex items-center gap-1.5 text-xs text-steel"><Trophy className="h-3.5 w-3.5 text-ember" />{t("a.kpiStreak")}</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums md:text-3xl">{d.streak}</p>
          <p className="text-xs text-steel">{t("a.kpiStreakSub")}</p>
        </div>
        <div className="card p-4">
          <p className="flex items-center gap-1.5 text-xs text-steel"><Activity className="h-3.5 w-3.5 text-ember" />{t("a.kpiWeight")}</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums md:text-3xl">{num(d.lastW, 1)}<span className="ml-1 text-sm font-medium text-steel">{t("common.kg")}</span></p>
          <p className={`text-xs font-semibold ${wDelta <= 0 ? "text-mint" : "text-rust"}`}>{t("a.kpiWeightSub", { d: `${wDelta > 0 ? "+" : ""}${num(wDelta, 1)}` })}</p>
        </div>
      </div>

      {/* volume + effort */}
      <Card title={t("a.volumeTitle")} hint={`${t("a.volumeHint")} · ${t("a.rpeHint")}`} icon={<Flame className="h-5 w-5 text-ember" />}>
        <div className="h-64 md:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={d.weeks} margin={{ top: 8, right: 0, left: -8, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#eceee9" />
              <XAxis dataKey="week" tickFormatter={weekLabel} tick={{ fontSize: 11, fill: STEEL }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="v" tickFormatter={(v) => (d.maxVolume >= 1000 ? `${num(v / 1000, 1)}k` : num(v))} tick={{ fontSize: 11, fill: STEEL }} axisLine={false} tickLine={false} width={46} />
              <YAxis yAxisId="r" orientation="right" domain={[5, 10]} tick={{ fontSize: 11, fill: STEEL }} axisLine={false} tickLine={false} width={28} />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(l) => t("a.week", { d: weekLabel(String(l)) })}
                formatter={(v, name) => (name === "avgRpe" ? [v == null ? "–" : num(Number(v), 1), "RPE"] : [`${num(Number(v))} ${t("common.kg")}`, t("w.volume")])}
              />
              <Bar yAxisId="v" dataKey="volume" radius={[6, 6, 0, 0]} maxBarSize={44}>
                {d.weeks.map((w, i) => <Cell key={w.week} fill={i === d.weeks.length - 1 ? INK : EMBER} />)}
              </Bar>
              <Line yAxisId="r" dataKey="avgRpe" stroke={INK} strokeWidth={2} dot={{ r: 3, fill: LIME, stroke: INK }} connectNulls type="monotone" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-xs text-steel">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-ember" />{t("w.volume")}</span>
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-ink" /><span className="-ml-2.5 h-2 w-2 rounded-full border border-ink bg-lime" />{t("a.rpeTitle")} (RPE)</span>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-5">
        {/* consistency */}
        <Card title={t("a.consistency")} icon={<CalendarCheck className="h-5 w-5 text-ember" />} className="lg:col-span-3">
          <div className="grid items-center gap-6 sm:grid-cols-[180px_1fr]">
            <div className="relative mx-auto h-44 w-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pie} dataKey="value" innerRadius={56} outerRadius={80} paddingAngle={2} stroke="none" startAngle={90} endAngle={-270}>
                    {pie.map((p) => <Cell key={p.name} fill={p.color} />)}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                <div><p className="font-display text-3xl font-bold tabular-nums">{num(d.adh.rate * 100)}%</p><p className="text-[11px] text-steel">{t("a.kpiAdherence")}</p></div>
              </div>
            </div>
            <div>
              <ul className="mb-4 flex flex-wrap gap-3 text-xs">
                {pie.map((p) => <li key={p.name} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />{p.name} <b className="tabular-nums">{p.value}</b></li>)}
              </ul>
              <p className="text-xs font-semibold text-steel">{t("a.heatmap")}</p>
              <div className="mt-2 grid max-w-[260px] grid-cols-[repeat(7,minmax(0,1fr))] gap-1 text-center text-[10px] text-steel">
                {weekdays.map((w, i) => <span key={i}>{w}</span>)}
                {d.heat.flat().map((c) => (
                  <span
                    key={c.key}
                    title={`${date(c.date.toISOString(), { day: "numeric", month: "short" })}${c.status ? ` · ${c.status === "COMPLETED" ? t("a.completed") : c.status === "MISSED" ? t("a.missed") : t("a.upcoming")}` : ""}`}
                    className={`aspect-square rounded-[4px] ${c.status === "COMPLETED" ? "bg-ember" : c.status === "MISSED" ? "bg-rust/25 ring-1 ring-inset ring-rust/40" : c.status === "SCHEDULED" ? "ring-1 ring-inset ring-ink/30" : c.future ? "bg-transparent" : "bg-bone"}`}
                  />
                ))}
              </div>
              <p className="mt-2 text-[11px] text-steel">{t("a.heatmapLegend")}</p>
            </div>
          </div>
        </Card>

        {/* muscle balance */}
        <Card title={t("a.muscleTitle")} hint={t("a.muscleHint")} icon={<Dumbbell className="h-5 w-5 text-ember" />} className="lg:col-span-2">
          <MuscleMap heat={heatScale} labels className="mx-auto h-48 w-full max-w-xs" />
          <ul className="mt-3 space-y-1.5">
            {muscleRows.map(({ m, v }) => (
              <li key={m} className="grid grid-cols-[88px_1fr_34px] items-center gap-2 text-xs">
                <span className="truncate text-steel">{tk(`m.${m}`)}</span>
                <span className="h-2 overflow-hidden rounded-full bg-bone"><span className="block h-full rounded-full bg-ember" style={{ width: `${(v / d.maxSets) * 100}%`, opacity: 0.35 + 0.65 * (v / d.maxSets) }} /></span>
                <span className="text-right font-semibold tabular-nums">{num(v, 0)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        {/* body weight */}
        <Card title={t("a.weightTitle")} icon={<Activity className="h-5 w-5 text-ember" />} className="lg:col-span-3">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={d.metrics} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="wfill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={EMBER} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={EMBER} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#eceee9" />
                <XAxis dataKey="recordedAt" tickFormatter={weekLabel} tick={{ fontSize: 11, fill: STEEL }} axisLine={false} tickLine={false} />
                <YAxis domain={["dataMin - 1", "dataMax + 1"]} tickFormatter={(v) => num(v, 0)} tick={{ fontSize: 11, fill: STEEL }} axisLine={false} tickLine={false} width={36} />
                <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => date(String(l), { day: "numeric", month: "long" })} formatter={(v) => [`${num(Number(v), 1)} ${t("common.kg")}`, t("a.kpiWeight")]} />
                <Area dataKey="weightKg" type="monotone" stroke={EMBER} strokeWidth={2.5} fill="url(#wfill)" dot={{ r: 3, fill: "#fff", stroke: EMBER, strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <div className="lg:col-span-2"><BmiCard heightCm={d.heightCm} weightKg={d.lastW} /></div>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        {/* strength trend */}
        <Card title={t("a.strengthTitle")} hint={t("a.strengthHint")} icon={<TrendingUp className="h-5 w-5 text-ember" />} className="lg:col-span-3">
          <div className="-mt-1 mb-3 flex flex-wrap gap-1.5">
            {lifts.map((id) => (
              <button key={id} type="button" className="pill px-3 py-1.5 text-xs" aria-pressed={lift === id} onClick={() => setLift(id)}>{exName(byId(id)!)}</button>
            ))}
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#eceee9" />
                <XAxis dataKey="week" tickFormatter={weekLabel} tick={{ fontSize: 11, fill: STEEL }} axisLine={false} tickLine={false} />
                <YAxis domain={["dataMin - 5", "dataMax + 5"]} tickFormatter={(v) => num(v, 0)} tick={{ fontSize: 11, fill: STEEL }} axisLine={false} tickLine={false} width={36} />
                <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => t("a.week", { d: weekLabel(String(l)) })} formatter={(v) => [`${num(Number(v), 1)} ${t("common.kg")}`, "e1RM"]} />
                <Line dataKey="value" type="monotone" stroke={INK} strokeWidth={2.5} connectNulls dot={{ r: 4, fill: LIME, stroke: INK, strokeWidth: 2 }} activeDot={{ r: 6, fill: EMBER }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* recent workouts */}
        <Card title={t("a.historyTitle")} icon={<CalendarCheck className="h-5 w-5 text-ember" />} className="lg:col-span-2">
          <ul className="divide-y divide-line">
            {d.recent.map((s) => {
              const done = s.status === "COMPLETED";
              const dt = new Date(s.completedAt ?? s.scheduledDate);
              return (
                <li key={s.id} className="flex items-center gap-3 py-2.5">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg text-center leading-none ${done ? "bg-ink text-bone" : "bg-rust/10 text-rust"}`}>
                    <span><span className="block font-display text-base font-bold">{dt.getDate()}</span><span className="text-[9px] uppercase">{date(dt.toISOString(), { month: "short" })}</span></span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{sessionTitle(s.title)}</p>
                    <p className="text-xs text-steel">{done ? `${t("a.nSets", { n: s.logs.length })} · ${num(volumeOf(s.logs))} ${t("common.kg")}` : t("a.skipped")}</p>
                  </div>
                  {done && <span className="rounded-full bg-bone px-2 py-1 text-[11px] font-bold tabular-nums">RPE {num(avgRpe(s.logs), 1)}</span>}
                </li>
              );
            })}
          </ul>
          <Link href="/dashboard/workout/1" className="btn-ember mt-3 w-full"><Dumbbell className="h-4 w-4" />{t("h.start")}</Link>
        </Card>
      </div>
    </div>
  );
}

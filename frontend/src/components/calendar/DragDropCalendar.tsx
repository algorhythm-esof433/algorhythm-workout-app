"use client";
// Drag-and-drop workout calendar (FR4) in a week or a month layout.
// A workout can be dragged to today or a later day (also out of a missed past day); completed ones stay put.
// On phones the week layout has a day picker on each card instead of dragging.
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, GripVertical, Play } from "lucide-react";
import { api } from "@/lib/apiClient";
import { useI18n } from "@/lib/i18n";
import { useSessionTitle } from "@/components/viz/bits";
import type { Session } from "@/types";

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const at = (day: string) => new Date(day + "T12:00:00");
export function weekOf(start: Date) {
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i); return iso(d); });
}

// legs and full-body days both load the legs and lower back hard
const heavy = (s: Session) => ["lower", "legs", "full"].includes(s.focus);
const TONE: Record<Session["focus"], string> = {
  upper: "bg-cobalt text-white", push: "bg-cobalt text-white", pull: "bg-cobalt text-white",
  lower: "bg-ember text-ink", legs: "bg-ember text-ink", full: "bg-ink text-bone",
};
const DOT: Record<Session["focus"], string> = {
  upper: "bg-cobalt", push: "bg-cobalt", pull: "bg-cobalt", lower: "bg-ember", legs: "bg-ember", full: "bg-ink",
};

type Msg = "" | "clash" | "double" | "fail" | "past";

export default function DragDropCalendar({ initial, days, demo = false, mode = "week", month }: {
  initial: Session[]; days: string[]; demo?: boolean; mode?: "week" | "month"; month?: number;
}) {
  const { t, locale } = useI18n();
  const sessionTitle = useSessionTitle();
  const [sessions, setSessions] = useState(initial);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>("");
  const today = iso(new Date());
  const open = (day: string) => day >= today;

  async function move(id: string, date: string) {
    const cur = sessions.find((s) => s.id === id);
    if (!cur || cur.date === date || cur.status === "COMPLETED") return;
    if (!open(date)) { setMsg("past"); return; }
    const prev = sessions;
    const next = sessions.map((s) => (s.id === id ? { ...s, date } : s));
    setSessions(next);
    const moved = { ...cur, date }, tt = at(date).getTime();
    const others = next.filter((s) => s.id !== id && s.status !== "SKIPPED");
    const clash = heavy(moved) && others.some((s) => heavy(s) && s.date !== date && Math.abs(at(s.date).getTime() - tt) <= 86_400_000);
    setMsg(others.some((s) => s.date === date) ? "double" : clash ? "clash" : "");
    if (demo) return;
    // PATCH /api/sessions/:id/reschedule  { scheduledDate: ISO }  (backend/src/routes/session.routes.ts)
    try { await api(`/api/sessions/${encodeURIComponent(id)}/reschedule`, { method: "PATCH", body: JSON.stringify({ scheduledDate: new Date(`${date}T12:00:00`).toISOString() }) }); }
    catch { setSessions(prev); setMsg("fail"); }
  }

  const dropProps = (day: string) => ({
    onDragOver: (e: React.DragEvent) => { if (drag && open(day)) { e.preventDefault(); setOver(day); } },
    onDragLeave: () => setOver((o) => (o === day ? null : o)),
    onDrop: () => { if (drag) void move(drag, day); setOver(null); setDrag(null); },
  });
  const dragProps = (s: Session) => s.status === "COMPLETED" ? {} : {
    draggable: true,
    onDragStart: (e: React.DragEvent) => { e.dataTransfer.effectAllowed = "move"; setDrag(s.id); },
    onDragEnd: () => { setDrag(null); setOver(null); },
  };
  const cellTone = (day: string) =>
    over === day ? "border-cobalt bg-cobalt/5 ring-2 ring-cobalt/20"
      : day === today ? "border-ember bg-white"
      : !open(day) ? "border-line/70 bg-bone/60"
      : "border-line bg-white";

  const msgText: Record<Exclude<Msg, "">, string> = { clash: t("c.clash"), double: t("c.double"), fail: t("c.moveFail"), past: t("c.past") };

  return (
    <div>
      {msg && (
        <p role="status" className={`animate-pop mb-4 rounded-lg border px-4 py-3 text-sm ${msg === "fail" || msg === "past" ? "border-rust/40 bg-rust/5 text-rust" : "border-ember/50 bg-ember/10 text-ink"}`}>
          {msgText[msg]}
        </p>
      )}

      {mode === "week" ? (
        <div className="grid gap-2 md:grid-cols-7">
          {days.map((day) => {
            const d = at(day), list = sessions.filter((s) => s.date === day);
            return (
              <div key={day} {...dropProps(day)} className={`min-h-24 rounded-xl border p-2 transition md:min-h-56 ${cellTone(day)}`}>
                <p className={`mb-2 flex items-baseline justify-between text-xs font-semibold ${day === today ? "text-ember" : "text-steel"}`}>
                  <span className="uppercase tracking-wide">{d.toLocaleDateString(locale, { weekday: "short" })}</span>
                  <span className={`font-display text-lg ${day === today ? "grid h-7 w-7 place-items-center rounded-full bg-ember text-sm text-ink" : "text-ink"}`}>{d.getDate()}</span>
                </p>
                <div className="space-y-2">
                  {list.map((s) => (
                    <div key={s.id} {...dragProps(s)}
                      className={`group rounded-lg p-2.5 text-sm shadow-sm transition ${TONE[s.focus]} ${s.status === "COMPLETED" ? "opacity-55" : "cursor-grab active:cursor-grabbing"} ${drag === s.id ? "opacity-40" : ""}`}>
                      <p className="flex items-start gap-1 font-semibold leading-tight">
                        {s.status !== "COMPLETED" && <GripVertical className="mt-0.5 hidden h-3.5 w-3.5 shrink-0 opacity-50 md:block" aria-hidden />}
                        {sessionTitle(s.title)}
                      </p>
                      {s.status === "COMPLETED"
                        ? <p className="mt-2 flex items-center justify-center gap-1 text-xs font-semibold"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden />{t("c.done")}</p>
                        : <Link href={`/dashboard/workout/${s.id}`} draggable={false}
                            className="mt-2 flex items-center justify-center gap-1 rounded-md bg-white/90 py-1 text-xs font-bold text-ink hover:bg-white">
                            <Play className="h-3 w-3" aria-hidden />{t("c.start")}
                          </Link>}
                      {s.status !== "COMPLETED" && (
                        <select aria-label={t("c.move", { t: sessionTitle(s.title) })} className="mt-2 w-full rounded-md bg-white/90 p-1 text-xs text-ink md:hidden"
                          value={day} onChange={(e) => move(s.id, e.target.value)}>
                          {days.filter((o) => o === day || open(o)).map((o) => <option key={o} value={o}>{at(o).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "short" })}</option>)}
                        </select>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div>
          <div className="grid grid-cols-7 gap-1 pb-1 text-center text-[11px] font-semibold uppercase tracking-wide text-steel">
            {days.slice(0, 7).map((day) => <span key={day}>{at(day).toLocaleDateString(locale, { weekday: "short" })}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((day) => {
              const d = at(day), list = sessions.filter((s) => s.date === day), outside = month !== undefined && d.getMonth() !== month;
              return (
                <div key={day} {...dropProps(day)} className={`min-h-16 rounded-lg border p-1 transition sm:min-h-24 sm:p-1.5 ${cellTone(day)} ${outside ? "opacity-45" : ""}`}>
                  <p className={`text-right text-xs font-semibold ${day === today ? "text-ember" : "text-steel"}`}>
                    <span className={day === today ? "inline-grid h-5 w-5 place-items-center rounded-full bg-ember text-ink" : ""}>{d.getDate()}</span>
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1 sm:block sm:space-y-1">
                    {list.map((s) => (
                      <Link key={s.id} href={s.status === "COMPLETED" ? "#" : `/dashboard/workout/${s.id}`} {...dragProps(s)}
                        onClick={(e) => { if (s.status === "COMPLETED") e.preventDefault(); }}
                        title={sessionTitle(s.title)}
                        className={`block rounded-md transition ${s.status === "COMPLETED" ? "opacity-55" : "cursor-grab"} ${drag === s.id ? "opacity-40" : ""}`}>
                        <span className={`block h-2 w-2 rounded-full sm:hidden ${DOT[s.focus]}`} aria-hidden />
                        <span className={`hidden truncate rounded-md px-1.5 py-1 text-[11px] font-semibold leading-tight sm:block ${TONE[s.focus]}`}>
                          {s.status === "COMPLETED" && "✓ "}{sessionTitle(s.title)}
                        </span>
                        <span className="sr-only sm:hidden">{sessionTitle(s.title)}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-steel">{t("c.monthHint")}</p>
        </div>
      )}
    </div>
  );
}

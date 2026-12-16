"use client";
import { useState } from "react";
import Link from "next/link";
import { Play } from "lucide-react";
import { api } from "@/lib/apiClient";
import { useI18n } from "@/lib/i18n";
import { useSessionTitle } from "@/components/viz/bits";
import type { Session } from "@/types";

const heavy = (s: Session) => ["lower", "legs"].includes(s.focus);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const at = (day: string) => new Date(day + "T12:00:00");
export function weekOf(start: Date) {
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i); return iso(d); });
}

// demo: moves stay on this page only (no backend to save them to)
export default function DragDropCalendar({ initial, days, demo = false }: { initial: Session[]; days: string[]; demo?: boolean }) {
  const { t, locale } = useI18n();
  const sessionTitle = useSessionTitle();
  const [sessions, setSessions] = useState(initial);
  const [drag, setDrag] = useState<string | null>(null);
  const [msg, setMsg] = useState<"" | "clash" | "fail">("");

  async function move(id: string, date: string) {
    const cur = sessions.find((s) => s.id === id); if (!cur || cur.date === date) return;
    const prev = sessions; const next = sessions.map((s) => (s.id === id ? { ...s, date } : s)); setSessions(next);
    const tt = at(date).getTime(), moved = { ...cur, date };
    const clash = heavy(moved) && next.some((s) => s.id !== id && heavy(s) && Math.abs(at(s.date).getTime() - tt) <= 86400000);
    setMsg(clash ? "clash" : "");
    if (demo) return;
    // PATCH /api/sessions/:id/reschedule  { scheduledDate: ISO }  (backend/src/routes/session.routes.ts)
    try { await api(`/api/sessions/${encodeURIComponent(id)}/reschedule`, { method: "PATCH", body: JSON.stringify({ scheduledDate: new Date(`${date}T12:00:00`).toISOString() }) }); }
    catch { setSessions(prev); setMsg("fail"); }
  }

  return (
    <div>
      {msg && <p role="status" className="mb-4 rounded-md border border-rust px-4 py-3 text-sm text-rust">{msg === "clash" ? t("c.clash") : t("c.moveFail")}</p>}
      <div className="grid gap-2 md:grid-cols-7">
        {days.map((day) => {
          const d = at(day);
          return (
            <div key={day} onDragOver={(e) => e.preventDefault()} onDrop={() => drag && move(drag, day)} className="min-h-24 rounded-md border border-line bg-white p-2 md:min-h-40">
              <p className="mb-2 text-xs font-semibold text-steel">{d.toLocaleDateString(locale, { weekday: "short", day: "numeric" })}</p>
              {sessions.filter((s) => s.date === day).map((s) => (
                <div key={s.id} draggable onDragStart={() => setDrag(s.id)} onDragEnd={() => setDrag(null)} className={`cursor-grab rounded bg-ink p-2 text-sm text-bone ${s.status === "COMPLETED" ? "opacity-60" : ""}`}>
                  {sessionTitle(s.title)}
                  {s.status === "COMPLETED"
                    ? <p className="mt-2 text-center text-xs font-semibold text-ember">✓ {t("c.done")}</p>
                    : <Link href={`/dashboard/workout/${s.id}`} className="mt-2 flex items-center justify-center gap-1 rounded bg-ember py-1 text-xs font-bold text-ink" draggable={false}>
                        <Play className="h-3 w-3" aria-hidden />{t("c.start")}
                      </Link>}
                  <select aria-label={t("c.move", { t: sessionTitle(s.title) })} className="mt-2 w-full rounded bg-bone p-1 text-xs text-ink md:hidden" value={day} onChange={(e) => move(s.id, e.target.value)}>
                    {days.map((o) => <option key={o} value={o}>{at(o).toLocaleDateString(locale, { weekday: "long" })}</option>)}
                  </select>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

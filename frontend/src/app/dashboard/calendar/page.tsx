"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import DragDropCalendar, { weekOf } from "@/components/calendar/DragDropCalendar";
import { DemoBadge } from "@/components/viz/bits";
import { api } from "@/lib/apiClient";
import { useI18n } from "@/lib/i18n";
import type { Session } from "@/types";

type Raw = { id: string; title: string; scheduledDate: string; status: Session["status"] };
const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

const monday = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
const focusOf = (title: string): Session["focus"] => {
  const s = title.toLowerCase();
  return /lower|leg|squat/.test(s) ? "lower" : /upper/.test(s) ? "upper" : /push/.test(s) ? "push" : /pull/.test(s) ? "pull" : "full";
};
// Demo week when the backend is not reachable (ids 1–3 match lib/tracker/demo.ts).
const demoWeek = (days: string[]): Session[] => [
  { id: "1", title: "Upper Body A", focus: "upper", date: days[0], status: "SCHEDULED" },
  { id: "2", title: "Lower Body A", focus: "lower", date: days[2], status: "SCHEDULED" },
  { id: "3", title: "Upper Body B", focus: "upper", date: days[4], status: "SCHEDULED" },
];

export default function CalendarPage() {
  const { t } = useI18n();
  const days = useMemo(() => weekOf(monday()), []);
  const [s, setS] = useState<Session[] | null>(null);
  const [real, setReal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // GET /api/sessions/calendar?start=&end=  -> { sessions: [{ id, title, scheduledDate, status }] }
  const load = useCallback(async () => {
    if (DEMO) { setReal(false); setS(demoWeek(days)); return; }
    try {
      const r = await api<{ sessions: Raw[] }>(`/api/sessions/calendar?start=${days[0]}&end=${days[6]}`);
      setReal(true); setErr("");
      setS(r.sessions.map((x) => ({ id: x.id, title: x.title, focus: focusOf(x.title), date: x.scheduledDate.slice(0, 10), status: x.status })));
    } catch {
      setReal(false); setS(demoWeek(days));
    }
  }, [days]);

  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect -- data fetch on mount

  async function generate() {
    setBusy(true); setErr("");
    try { await api("/api/plans/generate", { method: "POST" }); await load(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold">{t("c.title")}</h1>
        <DemoBadge source={s === null ? null : real ? "api" : "demo"} />
      </div>
      {err && <p role="alert" className="mb-4 text-sm text-rust">{err}</p>}
      {s !== null ? (
        <>
          {real && s.length === 0 && (
            <div className="mb-4 rounded-md border border-line bg-white p-4">
              <p className="text-sm text-steel">{t("c.empty")}</p>
              <button className="btn mt-3" disabled={busy} onClick={generate}>{busy ? t("c.generating") : t("c.generate")}</button>
            </div>
          )}
          <DragDropCalendar key={s.map((x) => x.id + x.date).join()} initial={s} days={days} demo={!real} />
        </>
      ) : (
        <p className="text-steel">{t("c.loading")}</p>
      )}
    </div>
  );
}

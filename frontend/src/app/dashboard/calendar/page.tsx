
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import DragDropCalendar, { weekOf } from "@/components/calendar/DragDropCalendar";
import { api } from "@/lib/apiClient";
import type { Session } from "@/types";

type Raw = {
  id: string;
  title: string;
  scheduledDate: string;
  status: Session["status"];
};

const monday = () => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};

const focusOf = (t: string): Session["focus"] => {
  const s = t.toLowerCase();
  return /lower|leg|squat/.test(s)
    ? "lower"
    : /upper/.test(s)
      ? "upper"
      : /push/.test(s)
        ? "push"
        : /pull/.test(s)
          ? "pull"
          : "full";
};

export default function CalendarPage() {
  const days = useMemo(() => weekOf(monday()), []);

  const [s, setS] = useState<Session[] | null>(null);
  const [real, setReal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    return api<{ sessions: Raw[] }>(
      `/api/sessions/calendar?start=${days[0]}&end=${days[6]}`
    )
      .then((r) => {
        setReal(true);
        setErr("");
        setS(
          r.sessions.map((x) => ({
            id: x.id,
            title: x.title,
            focus: focusOf(x.title),
            date: x.scheduledDate.slice(0, 10),
            status: x.status,
          }))
        );
      })
      .catch((e) => {
        setReal(false);
        setS([]);
        setErr((e as Error).message);
      });
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  async function generate() {
    setBusy(true);
    setErr("");

    try {
      await api("/api/plans/generate", { method: "POST" });
      await load();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="mb-6 font-display text-3xl font-bold">
        This week
      </h1>

      {err && (
        <p role="alert" className="mb-4 text-sm text-rust">
          {err}
        </p>
      )}

      {s !== null ? (
        <>
          {real && s.length === 0 && (
            <div className="mb-4 rounded-md border border-line bg-white p-4">
              <p className="text-sm text-steel">
                No workouts this week.
              </p>

              <button
                className="btn mt-3"
                disabled={busy}
                onClick={generate}
              >
                {busy ? "Building your plan..." : "Generate my plan"}
              </button>
            </div>
          )}

          <DragDropCalendar
            key={s.map((x) => x.id).join()}
            initial={s}
            days={days}
          />
        </>
      ) : (
        <p className="text-steel">Loading your schedule...</p>
      )}
    </div>
  );
}

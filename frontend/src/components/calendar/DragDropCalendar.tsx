
"use client";

import { useState } from "react";
import { api } from "@/lib/apiClient";
import type { Session } from "@/types";

const heavy = (s: Session) => ["lower", "legs"].includes(s.focus);

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const at = (day: string) => new Date(day + "T12:00:00");

export function weekOf(start: Date) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + i);
    return iso(d);
  });
}

export default function DragDropCalendar({
  initial,
  days,
}: {
  initial: Session[];
  days: string[];
}) {
  const [sessions, setSessions] = useState(initial);
  const [drag, setDrag] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  async function move(id: string, date: string) {
    const cur = sessions.find((s) => s.id === id);
    if (!cur || cur.date === date) return;

    const prev = sessions;
    const next = sessions.map((s) =>
      s.id === id ? { ...s, date } : s
    );

    setSessions(next);

    const t = at(date).getTime();
    const moved = { ...cur, date };

    const clash =
      heavy(moved) &&
      next.some(
        (s) =>
          s.id !== id &&
          heavy(s) &&
          Math.abs(at(s.date).getTime() - t) <= 86400000
      );

    setMsg(
      clash
        ? "Heads up: two leg or lower-body days are now back-to-back. Muscles need about 48 hours to recover."
        : ""
    );

    try {
      await api(`/api/sessions/${id}/reschedule`, {
        method: "PATCH",
        body: JSON.stringify({
          scheduledDate: new Date(`${date}T12:00:00`).toISOString(),
        }),
      });
    } catch {
      setSessions(prev);
      setMsg("Couldn't move that workout. It's back where it was.");
    }
  }

  return (
    <div>
      {msg && (
        <p
          role="status"
          className="mb-4 rounded-md border border-rust px-4 py-3 text-sm text-rust"
        >
          {msg}
        </p>
      )}

      <div className="grid gap-2 md:grid-cols-7">
        {days.map((day) => {
          const d = at(day);

          return (
            <div
              key={day}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => drag && move(drag, day)}
              className="min-h-24 rounded-md border border-line bg-white p-2 md:min-h-40"
            >
              <p className="mb-2 text-xs font-semibold text-steel">
                {d.toLocaleDateString("en", {
                  weekday: "short",
                  day: "numeric",
                })}
              </p>

              {sessions
                .filter((s) => s.date === day)
                .map((s) => (
                  <div
                    key={s.id}
                    draggable
                    onDragStart={() => setDrag(s.id)}
                    onDragEnd={() => setDrag(null)}
                    className="cursor-grab rounded bg-ink p-2 text-sm text-bone"
                  >
                    {s.title}

                    <select
                      aria-label={`Move ${s.title}`}
                      className="mt-2 w-full rounded bg-bone p-1 text-xs text-ink md:hidden"
                      value={day}
                      onChange={(e) => move(s.id, e.target.value)}
                    >
                      {days.map((o) => (
                        <option key={o} value={o}>
                          {at(o).toLocaleDateString("en", {
                            weekday: "long",
                          })}
                        </option>
                      ))}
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

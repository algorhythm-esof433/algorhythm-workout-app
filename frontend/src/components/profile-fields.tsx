"use client";
// Form pieces shared by onboarding and the profile page.
import { useId, type ReactNode } from "react";
import { Activity, AlertCircle, Cable, Check, Cog, Dumbbell, Flame, HeartPulse, PersonStanding, Trophy, Weight } from "lucide-react";
import type { Equipment, Goal, Tier } from "@/types";

export const GOALS: [Goal, ReactNode][] = [
  ["HYPERTROPHY", <Dumbbell key="h" />], ["STRENGTH", <Trophy key="s" />], ["WEIGHT_LOSS", <Flame key="w" />],
  ["ENDURANCE", <HeartPulse key="e" />], ["GENERAL_FITNESS", <Activity key="g" />],
];
export const TIERS: Tier[] = ["BEGINNER", "INTERMEDIATE", "ADVANCED"];
export const GEAR: [Equipment, ReactNode][] = [
  ["BODYWEIGHT", <PersonStanding key="b" />], ["DUMBBELL", <Dumbbell key="d" />], ["BARBELL", <Weight key="ba" />],
  ["CABLE", <Cable key="c" />], ["MACHINE", <Cog key="m" />],
];
// the same codes as the seed's contraindications, so the plan generator can filter on them
export const AREAS = ["SHOULDER", "KNEE", "LOWER_BACK", "WRIST", "ELBOW"] as const;

export function ErrorText({ children, id }: { children: ReactNode; id?: string }) {
  return <p id={id} className="mt-2 flex items-center gap-1 text-xs font-medium text-rust"><AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />{children}</p>;
}

export function Group({ label, error, action, children }: { label: ReactNode; error?: string; action?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="mt-8">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p id={id} className="text-sm font-semibold">{label}</p>{action}
      </div>
      {children}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function NumField({ label, unit, icon, value, onChange, onBlur, error, valid, field, placeholder, inputMode }: {
  label: string; unit: string; icon: ReactNode; value: string; onChange: (v: string) => void; onBlur: () => void;
  error?: string; valid: boolean; field: string; placeholder: string; inputMode: "numeric" | "decimal";
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>
      <div className={`flex items-center rounded-lg border bg-white transition focus-within:ring-2 ${error ? "border-rust focus-within:ring-rust/20" : "border-line focus-within:border-ember-deep focus-within:ring-ember/20"}`}>
        <span className={`pl-3.5 [&>svg]:h-4 [&>svg]:w-4 ${error ? "text-rust" : "text-steel"}`} aria-hidden>{icon}</span>
        <input id={id} data-field={field} type="text" inputMode={inputMode} autoComplete="off" value={value} placeholder={placeholder}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, "").slice(0, 6))} onBlur={onBlur}
          aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined}
          className="bare min-w-0 flex-1 bg-transparent px-3 py-3 font-display text-lg font-semibold tabular-nums outline-none placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:text-steel/40 focus-visible:outline-none" />
        {valid && value && !error ? <Check className="h-4 w-4 text-mint" aria-hidden /> : null}
        <span className="px-3.5 text-sm font-medium text-steel">{unit}</span>
      </div>
      {error && <ErrorText id={`${id}-err`}>{error}</ErrorText>}
    </div>
  );
}

export function Choice({ selected, onClick, icon, title, desc, multi, compact, field }: {
  selected: boolean; onClick: () => void; icon: ReactNode; title: string; desc?: string;
  multi?: boolean; compact?: boolean; field?: string;
}) {
  return (
    <button type="button" data-field={field} aria-pressed={selected} onClick={onClick}
      className={`relative flex w-full gap-3 rounded-xl border bg-white p-4 text-left transition hover:-translate-y-px hover:shadow-sm ${compact ? "flex-col" : "items-center"} ${selected ? "border-ember-deep ring-2 ring-ember/20" : "border-line hover:border-ink/25"}`}>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg transition [&>svg]:h-5 [&>svg]:w-5 ${selected ? "bg-ember text-ink" : "bg-bone text-ink"}`} aria-hidden>{icon}</span>
      <span className="min-w-0 pr-6">
        <span className="block font-semibold">{title}</span>
        {desc && <span className="mt-0.5 block text-sm leading-snug text-steel">{desc}</span>}
      </span>
      <span className={`absolute right-3.5 top-3.5 grid h-5 w-5 place-items-center border transition ${multi ? "rounded-md" : "rounded-full"} ${selected ? "border-ember bg-ember text-ink" : "border-line bg-white"}`} aria-hidden>
        {selected && <Check className="h-3 w-3" strokeWidth={3} />}
      </span>
    </button>
  );
}

export function Bars({ n }: { n: number }) {
  return (
    <span className="flex h-5 items-end gap-0.5">
      {[1, 2, 3].map((i) => <span key={i} className={`w-1.5 rounded-sm ${i <= n ? "bg-current" : "bg-current opacity-25"}`} style={{ height: `${i * 33}%` }} />)}
    </span>
  );
}

export function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition ${selected ? "border-ink bg-ink text-bone" : "border-line bg-white hover:border-ink/30"}`}>
      {selected && <Check className="h-3.5 w-3.5" aria-hidden />}{children}
    </button>
  );
}

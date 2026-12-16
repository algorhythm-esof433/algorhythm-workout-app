"use client";
// Small visual building blocks shared by the tracker, library and analytics screens.
import { Cable, Cog, Database, Dumbbell, PersonArmsSpread, Weight } from "lucide-react";
import type { Difficulty, Equipment, Source } from "@/lib/tracker/types";
import { useI18n } from "@/lib/i18n";

export function EquipmentIcon({ eq, className = "h-4 w-4" }: { eq: Equipment; className?: string }) {
  const Icon = { BODYWEIGHT: PersonArmsSpread, DUMBBELL: Dumbbell, BARBELL: Weight, CABLE: Cable, MACHINE: Cog }[eq];
  return <Icon className={className} aria-hidden />;
}

export function EquipmentChip({ eq, dark }: { eq: Equipment; dark?: boolean }) {
  const { tk } = useI18n();
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${dark ? "bg-white/10 text-bone" : "bg-bone text-ink"}`}>
      <EquipmentIcon eq={eq} className="h-3.5 w-3.5" />
      {tk(`eq.${eq}`)}
    </span>
  );
}

export function DifficultyDots({ level, dark }: { level: Difficulty; dark?: boolean }) {
  const { tk } = useI18n();
  return (
    <span className="inline-flex items-center gap-1.5 text-xs" title={tk(`diff.${level}`)}>
      <span className="flex gap-0.5" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span key={i} className={`h-2 w-2 rounded-full ${i <= level ? "bg-ember" : dark ? "bg-white/20" : "bg-line"}`} />
        ))}
      </span>
      <span className={dark ? "text-white/70" : "text-steel"}>{tk(`diff.${level}`)}</span>
    </span>
  );
}

export function DemoBadge({ source }: { source: Source | null }) {
  const { t } = useI18n();
  if (source !== "demo") return null;
  return (
    <span title={t("common.demoHint")} className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-steel/50 px-2.5 py-1 text-[11px] font-semibold text-steel">
      <Database className="h-3 w-3" aria-hidden />
      {t("common.demo")}
    </span>
  );
}

/** Circular progress ring (0..1). */
export function Ring({ value, size = 64, stroke = 7, color = "#ff6a13", track = "rgba(255,255,255,.15)", children }: {
  value: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: "stroke-dashoffset .4s ease" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

export function useExerciseName() {
  const { lang } = useI18n();
  return (e: { name: string; nameTr?: string }) => (lang === "tr" && e.nameTr ? e.nameTr : e.name);
}

export function useSessionTitle() {
  const { tk } = useI18n();
  // plan titles can carry a suffix, e.g. "Upper Body A (deload)" from aiPlanService
  return (title: string) => {
    const m = /^(.*?)(?: \((deload|next week)\))?$/.exec(title)!;
    return tk(`title.${m[1]}`, m[1]) + (m[2] ? ` (${tk(`title.${m[2]}`, m[2])})` : "");
  };
}

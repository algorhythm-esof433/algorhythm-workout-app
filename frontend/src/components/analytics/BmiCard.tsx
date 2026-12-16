"use client";
// BMI calculator with a semicircle gauge (WHO adult bands) and a permanent
// "screening, not diagnosis" badge (report Table 4.3.1, risk #4).
import { useState } from "react";
import { Info, Scale } from "lucide-react";
import { BMI_BANDS, bmiBand, bmiOf } from "@/lib/tracker/metrics";
import { useI18n } from "@/lib/i18n";

const MIN = 14, MAX = 40;
const CX = 110, CY = 105, R = 88;
const angle = (v: number) => Math.PI * (1 - (Math.min(MAX, Math.max(MIN, v)) - MIN) / (MAX - MIN));
const pt = (a: number, r = R) => [CX + r * Math.cos(a), CY - r * Math.sin(a)];
function arc(from: number, to: number) {
  const [x1, y1] = pt(angle(from)), [x2, y2] = pt(angle(to));
  return `M${x1},${y1} A${R},${R} 0 0 1 ${x2},${y2}`;
}

export default function BmiCard({ heightCm, weightKg }: { heightCm: number; weightKg: number }) {
  const { t, num } = useI18n();
  const [h, setH] = useState(String(heightCm));
  const [w, setW] = useState(String(weightKg));
  const hv = parseFloat(h.replace(",", ".")) || 0, wv = parseFloat(w.replace(",", ".")) || 0;
  const bmi = bmiOf(wv, hv);
  const valid = hv >= 100 && hv <= 250 && wv >= 30 && wv <= 300;
  const band = bmiBand(bmi);
  const color = BMI_BANDS.find((b) => b.band === band)!.color;
  const [nx, ny] = pt(angle(bmi), R - 22);

  return (
    <section className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Scale className="h-5 w-5 text-ember" aria-hidden />{t("a.bmiTitle")}</h2>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-cobalt/10 px-2.5 py-1 text-[11px] font-semibold text-cobalt">
          <Info className="h-3 w-3" aria-hidden />{t("a.bmiBadge")}
        </span>
      </div>

      <svg viewBox="0 0 220 122" className="mx-auto mt-3 w-full max-w-xs" role="img" aria-label={valid ? `BMI ${num(bmi, 1)}` : "BMI"}>
        {BMI_BANDS.map((b) => (
          <path key={b.band} d={arc(b.from, b.to)} stroke={b.color} strokeWidth={16} fill="none" opacity={band === b.band ? 1 : 0.35} />
        ))}
        {[18.5, 25, 30].map((v) => {
          const [x, y] = pt(angle(v), R + 15);
          return <text key={v} x={x} y={y} fontSize="8" textAnchor="middle" fill="#5b636b">{num(v, 1)}</text>;
        })}
        {valid && (
          <>
            <line x1={CX} y1={CY} x2={nx} y2={ny} stroke="#15181c" strokeWidth={3} strokeLinecap="round" style={{ transition: "all .4s" }} />
            <circle cx={CX} cy={CY} r={6} fill="#15181c" />
          </>
        )}
      </svg>
      <div className="-mt-1 text-center">
        <p className="font-display text-4xl font-bold tabular-nums" style={{ color: valid ? color : undefined }}>{valid ? num(bmi, 1) : "–"}</p>
        {valid && <p className="text-sm font-semibold" style={{ color }}>{t(`a.bmi.${band}` as "a.bmi.normal")}</p>}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <label className="text-xs font-medium text-steel">{t("a.height")}
          <input className="field mt-1 py-2 font-display text-lg font-semibold text-ink" inputMode="decimal" value={h} onChange={(e) => setH(e.target.value)} />
        </label>
        <label className="text-xs font-medium text-steel">{t("a.weightKg")}
          <input className="field mt-1 py-2 font-display text-lg font-semibold text-ink" inputMode="decimal" value={w} onChange={(e) => setW(e.target.value)} />
        </label>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-steel">
        {BMI_BANDS.map((b) => (
          <li key={b.band} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: b.color }} />
            {t(`a.bmi.${b.band}` as "a.bmi.normal")} {b.band === "under" ? `< ${num(18.5, 1)}` : b.band === "obese" ? `≥ 30` : `${num(b.from, 1)}–${num(b.to, 1)}`}
          </li>
        ))}
      </ul>
      <p className="mt-4 rounded-lg bg-bone p-3 text-xs leading-relaxed text-steel">{t("a.bmiDisclaimer")}</p>
    </section>
  );
}

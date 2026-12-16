"use client";
// Front + back body diagram. Highlights primary (solid) and secondary (light) muscles,
// can show a heat map (0..1 per muscle) and can work as a clickable filter.
import type { Muscle } from "@/lib/tracker/types";
import { useI18n } from "@/lib/i18n";

type Shape =
  | { k: "e"; cx: number; cy: number; rx: number; ry: number }
  | { k: "r"; x: number; y: number; w: number; h: number; r?: number }
  | { k: "p"; d: string };

// Both figures share one 220×200 viewBox: front centred on x=55, back on x=165.
const mirror = (s: Shape, cx: number): Shape[] => {
  if (s.k === "e") return [s, { ...s, cx: 2 * cx - s.cx }];
  if (s.k === "r") return [s, { ...s, x: 2 * cx - s.x - s.w }];
  return [s];
};
const F = 55, B = 165;

const REGIONS: { muscle: Muscle; view: "front" | "back"; shapes: Shape[] }[] = [
  // front
  { muscle: "SHOULDERS", view: "front", shapes: mirror({ k: "e", cx: 35, cy: 41, rx: 8.5, ry: 8 }, F) },
  { muscle: "CHEST", view: "front", shapes: mirror({ k: "r", x: 40.5, y: 35, w: 13.5, h: 18, r: 5 }, F) },
  { muscle: "BICEPS", view: "front", shapes: mirror({ k: "e", cx: 29, cy: 60, rx: 5.2, ry: 10.5 }, F) },
  {
    muscle: "CORE", view: "front",
    shapes: [0, 1, 2].flatMap((row) => mirror({ k: "r", x: 45, y: 56 + row * 10, w: 9, h: 8.5, r: 2.5 }, F)),
  },
  { muscle: "QUADS", view: "front", shapes: mirror({ k: "e", cx: 47.5, cy: 119, rx: 7.8, ry: 20 }, F) },
  { muscle: "CALVES", view: "front", shapes: mirror({ k: "e", cx: 47.5, cy: 160, rx: 5, ry: 13 }, F) },
  // back
  { muscle: "BACK", view: "back", shapes: [{ k: "p", d: `M${B},26 L${B - 15},38 L${B},47 L${B + 15},38 Z` }, ...mirror({ k: "r", x: 150, y: 45, w: 14, h: 25, r: 6 }, B), { k: "r", x: B - 8, y: 71, w: 16, h: 13, r: 4 }] },
  { muscle: "SHOULDERS", view: "back", shapes: mirror({ k: "e", cx: 145, cy: 41, rx: 8.5, ry: 8 }, B) },
  { muscle: "TRICEPS", view: "back", shapes: mirror({ k: "e", cx: 139, cy: 60, rx: 5.2, ry: 10.5 }, B) },
  { muscle: "GLUTES", view: "back", shapes: mirror({ k: "e", cx: 157.5, cy: 94, rx: 8.5, ry: 9 }, B) },
  { muscle: "HAMSTRINGS", view: "back", shapes: mirror({ k: "e", cx: 157.5, cy: 123, rx: 7.5, ry: 18 }, B) },
  { muscle: "CALVES", view: "back", shapes: mirror({ k: "e", cx: 157.5, cy: 159, rx: 6.2, ry: 13 }, B) },
];

// neutral body parts (head, neck, forearms, hips, knees, feet)
const BODY: Shape[] = [F, B].flatMap((c) => [
  { k: "e" as const, cx: c, cy: 15, rx: 9.5, ry: 10.5 },
  { k: "r" as const, x: c - 4, y: 24, w: 8, h: 8, r: 2 },
  ...mirror({ k: "e", cx: c - 30.5, cy: 83, rx: 4.3, ry: 11 }, c),
  ...mirror({ k: "e", cx: c - 32, cy: 98, rx: 3.4, ry: 3.8 }, c),
  { k: "r" as const, x: c - 12, y: c === F ? 86 : 84, w: 24, h: c === F ? 11 : 3, r: 4 },
  ...mirror({ k: "e", cx: c - 7.5, cy: 141, rx: 5, ry: 4 }, c),
  ...mirror({ k: "e", cx: c - 8.5, cy: 180, rx: 6, ry: 3 }, c),
]);

function draw(s: Shape, i: number, props: React.SVGProps<SVGElement>) {
  if (s.k === "e") return <ellipse key={i} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} {...(props as React.SVGProps<SVGEllipseElement>)} />;
  if (s.k === "r") return <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r ?? 3} {...(props as React.SVGProps<SVGRectElement>)} />;
  return <path key={i} d={s.d} {...(props as React.SVGProps<SVGPathElement>)} />;
}

export interface MuscleMapProps {
  primary?: Muscle[];
  secondary?: Muscle[];
  heat?: Partial<Record<Muscle, number>>; // 0..1
  selected?: Muscle[];
  onToggle?(m: Muscle): void;
  dark?: boolean;
  labels?: boolean;
  className?: string;
  title?: string;
}

export default function MuscleMap({ primary = [], secondary = [], heat, selected = [], onToggle, dark, labels, className = "", title }: MuscleMapProps) {
  const { t, tk } = useI18n();
  const base = dark ? "#2c333b" : "#e3e5df";
  const bodyFill = dark ? "#232930" : "#d3d6cf";

  const fillFor = (m: Muscle) => {
    if (selected.includes(m)) return "#2b4dff";
    if (primary.includes(m)) return "#ff6a13";
    if (secondary.includes(m)) return "#ffb07a";
    return base;
  };

  return (
    <svg viewBox={labels ? "0 0 220 206" : "0 0 220 190"} className={className} role="img" aria-label={title ?? t("l.primary")}>
      <g fill={bodyFill}>{BODY.map((s, i) => draw(s, i, {}))}</g>
      {REGIONS.map((r, ri) => {
        const h = heat?.[r.muscle];
        const interactive = !!onToggle;
        return (
          <g
            key={ri}
            role={interactive ? "button" : undefined}
            tabIndex={interactive ? 0 : undefined}
            aria-pressed={interactive ? selected.includes(r.muscle) : undefined}
            aria-label={interactive ? tk(`m.${r.muscle}`) : undefined}
            onClick={interactive ? () => onToggle!(r.muscle) : undefined}
            onKeyDown={interactive ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle!(r.muscle); } } : undefined}
            className={interactive ? "cursor-pointer outline-none transition hover:opacity-80 focus-visible:opacity-70" : undefined}
          >
            <title>{tk(`m.${r.muscle}`)}</title>
            {r.shapes.map((s, i) => draw(s, i, { fill: fillFor(r.muscle) }))}
            {h !== undefined && h > 0 && !selected.includes(r.muscle) &&
              r.shapes.map((s, i) => draw(s, 100 + i, { fill: "#ff6a13", fillOpacity: Math.min(1, 0.15 + h * 0.85) }))}
          </g>
        );
      })}
      {labels && (
        <g fontSize="9" fontWeight={600} textAnchor="middle" fill={dark ? "#9aa3ab" : "#5b636b"}>
          <text x={F} y={202}>{t("common.front")}</text>
          <text x={B} y={202}>{t("common.back")}</text>
        </g>
      )}
    </svg>
  );
}

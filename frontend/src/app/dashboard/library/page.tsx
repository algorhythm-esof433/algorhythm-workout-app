"use client";
// Curated Exercise Library (FR3): search, filter by muscle / equipment / difficulty,
// tap a muscle on the body map, open form cues and similar movements.
import { useEffect, useMemo, useState } from "react";
import { CirclePlay, Search, SlidersHorizontal, X } from "lucide-react";
import MuscleMap from "@/components/viz/MuscleMap";
import { DemoBadge, DifficultyDots, EquipmentChip, EquipmentIcon, useExerciseName } from "@/components/viz/bits";
import { getExercises } from "@/lib/tracker/api";
import { EQUIPMENT, MUSCLES, type Difficulty, type Equipment, type Exercise, type Muscle, type Source } from "@/lib/tracker/types";
import { useI18n } from "@/lib/i18n";

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export default function LibraryPage() {
  const { t, tk, lang, locale } = useI18n();
  const exName = useExerciseName();
  const [all, setAll] = useState<Exercise[] | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [q, setQ] = useState("");
  const [muscles, setMuscles] = useState<Muscle[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [levels, setLevels] = useState<Difficulty[]>([]);
  const [withSecondary, setWithSecondary] = useState(false); // also match exercises that work the muscle as a helper
  const [showFilters, setShowFilters] = useState(false);
  const [detail, setDetail] = useState<Exercise | null>(null);

  useEffect(() => {
    getExercises().then((r) => { setAll(r.data); setSource(r.source); });
  }, []);

  useEffect(() => {
    if (!detail) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDetail(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detail]);

  const list = useMemo(() => {
    if (!all) return [];
    const needle = q.trim().toLocaleLowerCase(locale);
    return all.filter((e) =>
      (!needle || e.name.toLocaleLowerCase(locale).includes(needle) || (e.nameTr ?? "").toLocaleLowerCase(locale).includes(needle)) &&
      (!muscles.length || muscles.includes(e.primaryMuscle) || (withSecondary && e.secondaryMuscles.some((m) => muscles.includes(m)))) &&
      (!equipment.length || equipment.includes(e.equipment)) &&
      (!levels.length || levels.includes(e.difficultyTier)));
  }, [all, q, muscles, equipment, levels, withSecondary, locale]);

  const counts = useMemo(() => Object.fromEntries(MUSCLES.map((m) => [m, (all ?? []).filter((e) => e.primaryMuscle === m).length])), [all]);
  const active = muscles.length + equipment.length + levels.length;
  const steps = (e: Exercise) => ((lang === "tr" && e.instructionsTr) || e.instructions || "").split("\n").filter(Boolean);
  const similar = (e: Exercise) => (all ?? []).filter((x) => x.id !== e.id && x.primaryMuscle === e.primaryMuscle).slice(0, 4);
  const videoHref = (e: Exercise) => e.videoUrl || `https://www.youtube.com/results?search_query=${encodeURIComponent(`${e.name} exercise form`)}`;
  const embed = (e: Exercise) => youTubeId(e.videoUrl);

  const filters = (
    <div className="space-y-4">
      <div>
        <p className="eyebrow mb-2 text-steel">{t("l.muscle")}</p>
        <div className="flex flex-wrap gap-1.5">
          {MUSCLES.map((m) => (
            <button key={m} type="button" className="pill px-3 py-1.5 text-xs" aria-pressed={muscles.includes(m)} onClick={() => setMuscles(toggle(muscles, m))}>
              {tk(`m.${m}`)} <span className="opacity-60">{counts[m]}</span>
            </button>
          ))}
        </div>
        <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs font-medium text-steel">
          <input type="checkbox" className="h-4 w-4 accent-cobalt" checked={withSecondary} onChange={(e) => setWithSecondary(e.target.checked)} />
          {t("l.withSecondary")}
        </label>
      </div>
      <div>
        <p className="eyebrow mb-2 text-steel">{t("l.equipment")}</p>
        <div className="flex flex-wrap gap-1.5">
          {EQUIPMENT.map((eq) => (
            <button key={eq} type="button" className="pill inline-flex items-center gap-1.5 px-3 py-1.5 text-xs" aria-pressed={equipment.includes(eq)} onClick={() => setEquipment(toggle(equipment, eq))}>
              <EquipmentIcon eq={eq} className="h-3.5 w-3.5" />{tk(`eq.${eq}`)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="eyebrow mb-2 text-steel">{t("l.difficulty")}</p>
        <div className="flex flex-wrap gap-1.5">
          {([1, 2, 3] as Difficulty[]).map((lv) => (
            <button key={lv} type="button" className="pill inline-flex items-center gap-1.5 px-3 py-1.5 text-xs" aria-pressed={levels.includes(lv)} onClick={() => setLevels(toggle(levels, lv))}>
              <span className="flex gap-0.5" aria-hidden>{[1, 2, 3].map((i) => <span key={i} className={`h-1.5 w-1.5 rounded-full ${i <= lv ? "bg-ember" : "bg-current opacity-25"}`} />)}</span>
              {tk(`diff.${lv}`)}
            </button>
          ))}
        </div>
      </div>
      {active > 0 && (
        <button type="button" onClick={() => { setMuscles([]); setEquipment([]); setLevels([]); }} className="inline-flex items-center gap-1 text-xs font-semibold text-cobalt">
          <X className="h-3.5 w-3.5" />{t("l.clear")}
        </button>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-ember">{t("nav.library")}</p>
          <h1 className="font-display text-3xl font-bold md:text-4xl">{t("l.title")}</h1>
          <p className="text-sm text-steel">{t("l.subtitle", { n: all?.length ?? "…" })}</p>
        </div>
        <DemoBadge source={source} />
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* body map + filters */}
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className="card overflow-hidden">
            <div className="bg-ink p-4">
              <MuscleMap dark labels selected={muscles} onToggle={(m) => setMuscles(toggle(muscles, m))} className="mx-auto h-48 w-full max-w-[260px] lg:h-64" title={t("l.tapMap")} />
              <p className="mt-2 text-center text-[11px] text-white/60">{t("l.tapMap")}</p>
            </div>
            <div className="hidden p-4 lg:block">{filters}</div>
          </div>
        </aside>

        <div className="min-w-0">
          <div className="flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">{t("l.search")}</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel" aria-hidden />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("l.search")} className="field pl-9" />
            </label>
            <button type="button" onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters} className="btn-ghost relative bg-white px-3 lg:hidden" aria-label={t("l.equipment")}>
              <SlidersHorizontal className="h-4 w-4" />
              {active > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-ember text-[10px] font-bold text-ink">{active}</span>}
            </button>
          </div>
          {showFilters && <div className="card mt-3 p-4 lg:hidden">{filters}</div>}

          <p className="mt-4 text-xs font-semibold text-steel">{t("l.results", { n: list.length })}</p>

          {!all ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-56 animate-pulse rounded-xl bg-white" />)}</div>
          ) : list.length === 0 ? (
            <p className="card mt-3 p-8 text-center text-steel">{t("l.empty")}</p>
          ) : (
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => setDetail(e)} className="card group block w-full overflow-hidden text-left transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-ink/5">
                    <div className="relative bg-gradient-to-br from-ink to-ink-2 px-3 pt-3">
                      <MuscleMap dark primary={[e.primaryMuscle]} secondary={e.secondaryMuscles} className="mx-auto h-32 w-full max-w-[200px]" />
                      <span className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white/10 text-bone"><EquipmentIcon eq={e.equipment} /></span>
                    </div>
                    <div className="p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-ember">{tk(`m.${e.primaryMuscle}`)}</p>
                      <h2 className="mt-0.5 font-display text-lg font-bold leading-tight group-hover:text-cobalt">{exName(e)}</h2>
                      {lang === "tr" && e.nameTr && e.nameTr !== e.name && <p className="text-xs text-steel">{e.name}</p>}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <EquipmentChip eq={e.equipment} />
                        <DifficultyDots level={e.difficultyTier} />
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {detail && (
        <div className="fixed inset-0 z-50 flex items-end justify-end bg-ink/60 sm:items-stretch" onClick={() => setDetail(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="ex-title" onClick={(e) => e.stopPropagation()}
            className="animate-pop max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white sm:max-h-none sm:max-w-md sm:rounded-none">
            <div className="relative bg-ink p-5 text-bone">
              <button type="button" onClick={() => setDetail(null)} aria-label={t("common.close")} className="absolute right-3 top-3 rounded-md bg-white/10 p-2"><X className="h-4 w-4" /></button>
              <p className="eyebrow text-ember">{tk(`m.${detail.primaryMuscle}`)} · {tk(`pat.${detail.movementPattern}`, detail.movementPattern)}</p>
              <h2 id="ex-title" className="mt-1 pr-10 font-display text-2xl font-bold">{exName(detail)}</h2>
              <MuscleMap dark labels primary={[detail.primaryMuscle]} secondary={detail.secondaryMuscles} className="mx-auto mt-3 h-56 w-full max-w-xs" />
              <div className="mt-3 flex flex-wrap gap-2"><EquipmentChip eq={detail.equipment} dark /><DifficultyDots level={detail.difficultyTier} dark /></div>
            </div>
            <div className="space-y-5 p-5">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-xs text-steel">{t("l.primary")}</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 font-semibold"><span className="h-2.5 w-2.5 rounded-full bg-ember" />{tk(`m.${detail.primaryMuscle}`)}</p></div>
                <div><p className="text-xs text-steel">{t("l.secondary")}</p>
                  <p className="mt-1 flex flex-wrap gap-1">{detail.secondaryMuscles.length ? detail.secondaryMuscles.map((m) => (
                    <span key={m} className="inline-flex items-center gap-1 rounded-full bg-[#ffb07a]/25 px-2 py-0.5 text-xs font-medium">{tk(`m.${m}`)}</span>)) : <span className="text-steel">–</span>}</p></div>
              </div>
              <div>
                <h3 className="font-display text-lg font-bold">{t("l.steps")}</h3>
                {steps(detail).length === 0 && <p className="mt-2 text-sm text-steel">{t("l.noSteps")}</p>}
                <ol className="mt-3 space-y-3">
                  {steps(detail).map((s, i) => (
                    <li key={i} className="flex gap-3 text-sm">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink font-display text-xs font-bold text-bone">{i + 1}</span>
                      <span className="pt-1">{s}</span>
                    </li>
                  ))}
                </ol>
              </div>
              {embed(detail) ? (
                <div>
                  <h3 className="font-display text-lg font-bold">{t("l.demo")}</h3>
                  <div className="mt-3 aspect-video overflow-hidden rounded-xl bg-ink">
                    <iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${embed(detail)}?rel=0`} title={t("l.demoOf", { name: exName(detail) })}
                      loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
                  </div>
                </div>
              ) : (
                <div>
                  <a href={videoHref(detail)} target="_blank" rel="noopener noreferrer" className="btn-ember w-full"><CirclePlay className="h-5 w-5" />{t("l.video")}</a>
                  <p className="mt-1.5 text-center text-[11px] text-steel">{t("l.videoSearch")}</p>
                </div>
              )}
              {similar(detail).length > 0 && (
                <div>
                  <h3 className="font-display text-lg font-bold">{t("l.similar")}</h3>
                  <ul className="mt-2 grid grid-cols-2 gap-2">
                    {similar(detail).map((s) => (
                      <li key={s.id}>
                        <button type="button" onClick={() => setDetail(s)} className="flex w-full items-center gap-2 rounded-lg border border-line p-2 text-left text-xs transition hover:border-ink">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-bone"><EquipmentIcon eq={s.equipment} /></span>
                          <span className="font-semibold leading-tight">{exName(s)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** The video id of a YouTube watch, short or embed link; null for anything else. */
function youTubeId(url?: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    const id = host === "youtu.be" ? u.pathname.slice(1)
      : host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")
        ? u.searchParams.get("v") ?? u.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1] ?? null
        : null;
    return id && /^[\w-]{6,20}$/.test(id) ? id : null;
  } catch { return null; }
}

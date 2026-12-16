"use client";
// Onboarding: four short steps after sign-up, in the same split layout as the log-in screens.
// Front-end checks use lib/validation.ts; the backend (PUT /api/users/onboarding) checks the
// same limits and answers with per-field codes, which are shown under the matching field.
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Activity, AlertCircle, ArrowLeft, ArrowRight, Cable, CalendarDays, Check, Cog, Dumbbell, Flame, HeartPulse,
  Loader2, PersonStanding, Ruler, Scale, ShieldCheck, Sparkles, Target, Trophy, User, Weight,
} from "lucide-react";
import { api, ApiError } from "@/lib/apiClient";
import { useAuth } from "@/lib/authContext";
import { LanguageToggle, useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n/messages";
import { checkAge, checkHeight, checkWeight, ONBOARDING_LIMITS, parseNum } from "@/lib/validation";
import { DarkBackdrop, Logo } from "@/components/brand";
import type { Equipment, Goal, Tier } from "@/types";

const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

const GOALS: [Goal, ReactNode][] = [
  ["HYPERTROPHY", <Dumbbell key="h" />], ["STRENGTH", <Trophy key="s" />], ["WEIGHT_LOSS", <Flame key="w" />],
  ["ENDURANCE", <HeartPulse key="e" />], ["GENERAL_FITNESS", <Activity key="g" />],
];
const TIERS: Tier[] = ["BEGINNER", "INTERMEDIATE", "ADVANCED"];
const GEAR: [Equipment, ReactNode][] = [
  ["BODYWEIGHT", <PersonStanding key="b" />], ["DUMBBELL", <Dumbbell key="d" />], ["BARBELL", <Weight key="ba" />],
  ["CABLE", <Cable key="c" />], ["MACHINE", <Cog key="m" />],
];
// the same codes as the seed's contraindications, so the plan generator can filter on them
const AREAS = ["SHOULDER", "KNEE", "LOWER_BACK", "WRIST", "ELBOW"] as const;
// an example spread of training days (Mon = 0) for each weekly count
const WEEK: Record<number, number[]> = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };

// backend field names, so server errors land on the right field
type Field = "age" | "heightCm" | "weightKg" | "goal" | "experienceLevel" | "availableEquipment" | "daysPerWeek" | "injuryContraindications" | "disclaimerAccepted";
const STEP_FIELDS: Field[][] = [
  ["age", "heightCm", "weightKg"],
  ["goal", "experienceLevel"],
  ["availableEquipment", "daysPerWeek"],
  ["injuryContraindications", "disclaimerAccepted"],
];
const STEPS = [["ob.s1", "ob.s1d"], ["ob.s2", "ob.s2d"], ["ob.s3", "ob.s3d"], ["ob.s4", "ob.s4d"]] as const;

export default function Onboarding() {
  const router = useRouter();
  const { t } = useI18n();
  const { user, loading, refresh } = useAuth();

  const [step, setStep] = useState(0);
  const [nums, setNums] = useState({ age: "", heightCm: "", weightKg: "" });
  const [goal, setGoal] = useState<Goal | null>(null);
  const [tier, setTier] = useState<Tier | null>(null);
  const [gear, setGear] = useState<Equipment[]>([]);
  const [days, setDays] = useState(3);
  const [areas, setAreas] = useState<string[]>([]);
  const [accepted, setAccepted] = useState(false);

  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [tried, setTried] = useState<boolean[]>([false, false, false, false]);
  const [server, setServer] = useState<Partial<Record<Field | "form", string>>>({});
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  // this page needs a signed-in user (demo mode has none)
  useEffect(() => { if (!DEMO && !loading && !user) router.replace("/login"); }, [loading, user, router]);

  const local: Partial<Record<Field, string | null>> = {
    age: checkAge(nums.age),
    heightCm: checkHeight(nums.heightCm),
    weightKg: checkWeight(nums.weightKg),
    goal: goal ? null : "GOAL_REQUIRED",
    experienceLevel: tier ? null : "LEVEL_REQUIRED",
    availableEquipment: gear.length ? null : "EQUIPMENT_REQUIRED",
    daysPerWeek: days >= ONBOARDING_LIMITS.days.min && days <= ONBOARDING_LIMITS.days.max ? null : "DAYS_RANGE",
    disclaimerAccepted: accepted ? null : "DISCLAIMER_REQUIRED",
  };
  const stepOf = (f: Field) => STEP_FIELDS.findIndex((fs) => fs.includes(f));
  const errorFor = (f: Field) => {
    const code = server[f] ?? local[f];
    return code && (tried[stepOf(f)] || touched[f] || server[f]) ? t(`v.${code}` as MessageKey) : undefined;
  };
  const clearServer = (f: Field) => setServer((s) => (s[f] || s.form ? { ...s, [f]: undefined, form: undefined } : s));

  function goTo(n: number) {
    setStep(n);
    requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function focusFirst(fields: Field[]) {
    const bad = fields.find((f) => server[f] ?? local[f]);
    if (bad) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-field="${bad}"]`)?.focus());
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const fields = STEP_FIELDS[step];
    if (fields.some((f) => server[f] ?? local[f])) {
      setTried((a) => a.map((v, i) => (i === step ? true : v)));
      focusFirst(fields);
      return;
    }
    if (step < 3) return goTo(step + 1);

    // last step: re-check everything, then save
    const firstBad = STEP_FIELDS.findIndex((fs) => fs.some((f) => local[f]));
    if (firstBad >= 0) {
      setTried((a) => a.map((v, i) => (i === firstBad ? true : v)));
      goTo(firstBad);
      return;
    }
    setBusy(true);
    setServer({});
    try {
      await api("/api/users/onboarding", {
        method: "PUT",
        body: JSON.stringify({
          age: parseNum(nums.age), heightCm: parseNum(nums.heightCm), weightKg: parseNum(nums.weightKg),
          goal, experienceLevel: tier, availableEquipment: gear, daysPerWeek: days,
          injuryContraindications: areas, disclaimerAccepted: accepted,
        }),
      });
    } catch (err) {
      setBusy(false);
      const ae = err instanceof ApiError ? err : null;
      if (ae?.fields && Object.keys(ae.fields).length) {
        const f = ae.fields as Partial<Record<Field, string>>;
        setServer(f);
        const s = Math.min(...(Object.keys(f) as Field[]).map(stepOf).filter((i) => i >= 0));
        if (Number.isFinite(s)) {
          setTried((a) => a.map((v, i) => (i === s ? true : v)));
          goTo(s);
        }
        return;
      }
      setServer({ form: ae?.status === 401 ? "UNAUTHORIZED" : ae?.code === "NETWORK" ? "NETWORK" : "SERVER" });
      return;
    }
    void refresh().catch(() => {}); // the dashboard shows the new profile
    try {
      await api("/api/plans/generate", { method: "POST" });
      router.push("/dashboard/calendar");
    } catch {
      // the profile is saved; the calendar has its own "Generate my plan" button
      setServer({ form: "PLAN_FAIL" });
      setTimeout(() => router.push("/dashboard/calendar"), 2500);
    }
  }

  const formMsg = server.form === "PLAN_FAIL" ? t("ob.planFail") : server.form ? t(`v.${server.form}` as MessageKey) : null;
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <main className="min-h-screen bg-bone lg:grid lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <SidePanel step={step} onStep={(n) => n < step && goTo(n)}
        summary={{ nums, goal, tier, gear, days, areas, valid: !local.age && !local.heightCm && !local.weightKg }} />

      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" className="lg:invisible"><Logo small /></Link>
          <LanguageToggle />
        </header>

        <div ref={top} className="mx-auto w-full max-w-[600px] flex-1 scroll-mt-6 py-8 lg:py-12">
          {/* progress */}
          <div className="flex gap-1.5" aria-hidden>
            {STEPS.map((_, i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i < step ? "bg-ink" : i === step ? "bg-ember" : "bg-line"}`} />
            ))}
          </div>
          <p className="eyebrow mt-6 text-ember">{t("ob.step", { n: step + 1, total: 4 })} · {t(STEPS[step][0])}</p>

          <form onSubmit={submit} noValidate>
            <div key={step} className="animate-pop">
              {step === 0 && (
                <>
                  <Title title={t("ob.s1Title")} sub={t("ob.s1Sub")} />
                  <div className="mt-8 grid gap-5 sm:grid-cols-3">
                    {([["age", "ob.age", t("ob.years"), <User key="u" />, "25", "numeric"],
                      ["heightCm", "ob.height", "cm", <Ruler key="r" />, "175", "decimal"],
                      ["weightKg", "ob.weight", "kg", <Scale key="s" />, "70", "decimal"]] as const).map(([f, label, unit, icon, ph, mode]) => (
                      <NumField key={f} label={t(label)} unit={unit} icon={icon} placeholder={ph} inputMode={mode}
                        value={nums[f]} error={errorFor(f)} valid={!local[f]} field={f}
                        onChange={(v) => { setNums((n) => ({ ...n, [f]: v })); clearServer(f); }}
                        onBlur={() => nums[f] && setTouched((x) => ({ ...x, [f]: true }))} />
                    ))}
                  </div>
                </>
              )}

              {step === 1 && (
                <>
                  <Title title={t("ob.s2Title")} sub={t("ob.s2Sub")} />
                  <Group label={t("ob.goal")} error={errorFor("goal")}>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {GOALS.map(([g, icon], i) => (
                        <Choice key={g} selected={goal === g} icon={icon} title={t(`ob.g.${g}` as MessageKey)} desc={t(`ob.g.${g}.d` as MessageKey)}
                          field={i === 0 ? "goal" : undefined} onClick={() => { setGoal(g); clearServer("goal"); }} />
                      ))}
                    </div>
                  </Group>
                  <Group label={t("ob.level")} error={errorFor("experienceLevel")}>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {TIERS.map((v, i) => (
                        <Choice key={v} selected={tier === v} compact icon={<Bars n={i + 1} />} title={t(`ob.t.${v}` as MessageKey)} desc={t(`ob.t.${v}.d` as MessageKey)}
                          field={i === 0 ? "experienceLevel" : undefined} onClick={() => { setTier(v); clearServer("experienceLevel"); }} />
                      ))}
                    </div>
                  </Group>
                </>
              )}

              {step === 2 && (
                <>
                  <Title title={t("ob.s3Title")} sub={t("ob.s3Sub")} />
                  <Group label={t("ob.gear")} error={errorFor("availableEquipment")}
                    action={<button type="button" className="text-sm font-semibold text-cobalt hover:underline"
                      onClick={() => { setGear(gear.length === GEAR.length ? [] : GEAR.map(([g]) => g)); clearServer("availableEquipment"); }}>
                      {gear.length === GEAR.length ? t("ob.clear") : t("ob.all")}</button>}>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {GEAR.map(([g, icon], i) => (
                        <Choice key={g} selected={gear.includes(g)} multi icon={icon} title={t(`ob.e.${g}` as MessageKey)}
                          field={i === 0 ? "availableEquipment" : undefined}
                          onClick={() => { setGear(toggle(gear, g)); clearServer("availableEquipment"); }} />
                      ))}
                    </div>
                  </Group>
                  <Group label={t("ob.days")} error={errorFor("daysPerWeek")}>
                    <div className="grid grid-cols-5 gap-2 rounded-xl border border-line bg-white p-1.5">
                      {[2, 3, 4, 5, 6].map((n, i) => (
                        <button key={n} type="button" aria-pressed={days === n} data-field={i === 0 ? "daysPerWeek" : undefined}
                          onClick={() => { setDays(n); clearServer("daysPerWeek"); }}
                          className={`rounded-lg py-2.5 text-sm font-semibold transition ${days === n ? "bg-ink text-bone shadow-sm" : "text-steel hover:bg-bone hover:text-ink"}`}>
                          {n}
                        </button>
                      ))}
                    </div>
                    <div className="mt-4 rounded-xl border border-line bg-white p-4">
                      <div className="flex items-center justify-between">
                        <p className="flex items-center gap-2 text-sm font-semibold"><CalendarDays className="h-4 w-4 text-cobalt" aria-hidden />{t("ob.daysVal", { n: days })}</p>
                      </div>
                      <ol className="mt-3 grid grid-cols-7 gap-1.5">
                        {t("ob.wd").split(",").map((d, i) => {
                          const on = WEEK[days]?.includes(i);
                          return (
                            <li key={d} className={`flex flex-col items-center gap-1.5 rounded-lg py-2 text-[11px] font-semibold transition ${on ? "bg-ember/15 text-ink" : "bg-bone text-steel/70"}`}>
                              {d}<span className={`h-2 w-2 rounded-full ${on ? "bg-ember" : "bg-line"}`} />
                            </li>
                          );
                        })}
                      </ol>
                      <p className="mt-3 text-xs text-steel">{t("ob.daysHint")}</p>
                    </div>
                  </Group>
                </>
              )}

              {step === 3 && (
                <>
                  <Title title={t("ob.s4Title")} sub={t("ob.s4Sub")} />
                  <Group label={<>{t("ob.avoid")} <span className="font-normal text-steel">({t("ob.optional")})</span></>} error={errorFor("injuryContraindications")}>
                    <div className="flex flex-wrap gap-2">
                      <Chip selected={areas.length === 0} onClick={() => setAreas([])}>{t("ob.noInjury")}</Chip>
                      {AREAS.map((a) => (
                        <Chip key={a} selected={areas.includes(a)} onClick={() => { setAreas(toggle(areas, a)); clearServer("injuryContraindications"); }}>
                          {t(`ob.i.${a}` as MessageKey)}
                        </Chip>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-steel">{t("ob.avoidHint")}</p>
                  </Group>

                  <div className="mt-8 rounded-xl border border-line bg-white">
                    <p className="border-b border-line px-4 py-3 text-sm font-semibold">{t("ob.review")}</p>
                    <dl className="divide-y divide-line text-sm">
                      <Review label={t("ob.s1")} onEdit={() => goTo(0)} edit={t("ob.edit")}
                        value={t("ob.profile", { age: nums.age, h: nums.heightCm, w: nums.weightKg })} />
                      <Review label={t("ob.s2")} onEdit={() => goTo(1)} edit={t("ob.edit")}
                        value={`${goal ? t(`ob.g.${goal}` as MessageKey) : "—"} · ${tier ? t(`ob.t.${tier}` as MessageKey) : "—"}`} />
                      <Review label={t("ob.s3")} onEdit={() => goTo(2)} edit={t("ob.edit")}
                        value={`${gear.map((g) => t(`ob.e.${g}` as MessageKey)).join(", ")} · ${t("ob.daysVal", { n: days })}`} />
                    </dl>
                  </div>

                  <div className="mt-5">
                    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm leading-relaxed transition ${errorFor("disclaimerAccepted") ? "border-rust bg-rust/5" : accepted ? "border-cobalt/40 bg-cobalt/5" : "border-line bg-white"}`}>
                      <input data-field="disclaimerAccepted" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-cobalt" checked={accepted}
                        aria-invalid={!!errorFor("disclaimerAccepted")}
                        onChange={(e) => { setAccepted(e.target.checked); clearServer("disclaimerAccepted"); }} />
                      <span>
                        <span className="flex items-center gap-1.5 font-semibold"><ShieldCheck className="h-4 w-4 text-cobalt" aria-hidden />{t("ob.accept")}</span>
                        <span className="mt-1 block text-steel">{t("ob.health")}</span>
                      </span>
                    </label>
                    {errorFor("disclaimerAccepted") && <ErrorText>{errorFor("disclaimerAccepted")}</ErrorText>}
                  </div>
                </>
              )}
            </div>

            {formMsg && (
              <div role="alert" className="animate-pop mt-6 flex items-start gap-2.5 rounded-lg border border-rust/30 bg-rust/5 px-3.5 py-3 text-sm text-rust">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{formMsg}
              </div>
            )}

            <div className="mt-10 flex items-center gap-3">
              {step > 0 && (
                <button type="button" className="btn-ghost bg-white px-5" onClick={() => goTo(step - 1)} disabled={busy}>
                  <ArrowLeft className="h-4 w-4" aria-hidden />{t("ob.back")}
                </button>
              )}
              <button type="submit" className={`${step === 3 ? "btn-ember" : "btn"} flex-1 py-3.5 text-base`} disabled={busy}>
                {busy ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t("ob.saving")}</>
                  : step === 3 ? <><Sparkles className="h-4 w-4" aria-hidden />{t("ob.finish")}</>
                  : <>{t("ob.next")}<ArrowRight className="h-4 w-4" aria-hidden /></>}
              </button>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}

/* ---------- pieces ---------- */

function Title({ title, sub }: { title: string; sub: string }) {
  return (
    <>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-2 text-steel">{sub}</p>
    </>
  );
}

function ErrorText({ children, id }: { children: ReactNode; id?: string }) {
  return <p id={id} className="mt-2 flex items-center gap-1 text-xs font-medium text-rust"><AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />{children}</p>;
}

function Group({ label, error, action, children }: { label: ReactNode; error?: string; action?: ReactNode; children: ReactNode }) {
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

function NumField({ label, unit, icon, value, onChange, onBlur, error, valid, field, placeholder, inputMode }: {
  label: string; unit: string; icon: ReactNode; value: string; onChange: (v: string) => void; onBlur: () => void;
  error?: string; valid: boolean; field: string; placeholder: string; inputMode: "numeric" | "decimal";
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>
      <div className={`flex items-center rounded-lg border bg-white transition focus-within:ring-2 ${error ? "border-rust focus-within:ring-rust/20" : "border-line focus-within:border-cobalt focus-within:ring-cobalt/20"}`}>
        <span className={`pl-3.5 [&>svg]:h-4 [&>svg]:w-4 ${error ? "text-rust" : "text-steel"}`} aria-hidden>{icon}</span>
        <input id={id} data-field={field} type="text" inputMode={inputMode} autoComplete="off" value={value} placeholder={placeholder}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, "").slice(0, 6))} onBlur={onBlur}
          aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined}
          className="min-w-0 flex-1 bg-transparent px-3 py-3 font-display text-lg font-semibold tabular-nums outline-none placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:text-steel/40 focus-visible:outline-none" />
        {valid && value && !error ? <Check className="h-4 w-4 text-mint" aria-hidden /> : null}
        <span className="px-3.5 text-sm font-medium text-steel">{unit}</span>
      </div>
      {error && <ErrorText id={`${id}-err`}>{error}</ErrorText>}
    </div>
  );
}

function Choice({ selected, onClick, icon, title, desc, multi, compact, field }: {
  selected: boolean; onClick: () => void; icon: ReactNode; title: string; desc?: string;
  multi?: boolean; compact?: boolean; field?: string;
}) {
  return (
    <button type="button" data-field={field} aria-pressed={selected} onClick={onClick}
      className={`relative flex w-full gap-3 rounded-xl border bg-white p-4 text-left transition hover:-translate-y-px hover:shadow-sm ${compact ? "flex-col" : "items-center"} ${selected ? "border-cobalt ring-2 ring-cobalt/15" : "border-line hover:border-ink/25"}`}>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg transition [&>svg]:h-5 [&>svg]:w-5 ${selected ? "bg-cobalt text-white" : "bg-bone text-ink"}`} aria-hidden>{icon}</span>
      <span className="min-w-0 pr-6">
        <span className="block font-semibold">{title}</span>
        {desc && <span className="mt-0.5 block text-sm leading-snug text-steel">{desc}</span>}
      </span>
      <span className={`absolute right-3.5 top-3.5 grid h-5 w-5 place-items-center border transition ${multi ? "rounded-md" : "rounded-full"} ${selected ? "border-cobalt bg-cobalt text-white" : "border-line bg-white"}`} aria-hidden>
        {selected && <Check className="h-3 w-3" strokeWidth={3} />}
      </span>
    </button>
  );
}

function Bars({ n }: { n: number }) {
  return (
    <span className="flex h-5 items-end gap-0.5">
      {[1, 2, 3].map((i) => <span key={i} className={`w-1.5 rounded-sm ${i <= n ? "bg-current" : "bg-current opacity-25"}`} style={{ height: `${i * 33}%` }} />)}
    </span>
  );
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition ${selected ? "border-ink bg-ink text-bone" : "border-line bg-white hover:border-ink/30"}`}>
      {selected && <Check className="h-3.5 w-3.5" aria-hidden />}{children}
    </button>
  );
}

function Review({ label, value, onEdit, edit }: { label: string; value: string; onEdit: () => void; edit: string }) {
  return (
    <div className="flex items-center gap-4 px-4 py-3">
      <dt className="w-24 shrink-0 text-steel">{label}</dt>
      <dd className="min-w-0 flex-1 font-medium">{value}</dd>
      <button type="button" onClick={onEdit} className="text-xs font-semibold text-cobalt hover:underline">{edit}</button>
    </div>
  );
}

/** Dark left half on large screens: the steps and a live summary of the answers. */
function SidePanel({ step, onStep, summary }: {
  step: number; onStep: (n: number) => void;
  summary: { nums: { age: string; heightCm: string; weightKg: string }; goal: Goal | null; tier: Tier | null; gear: Equipment[]; days: number; areas: string[]; valid: boolean };
}) {
  const { t } = useI18n();
  const s = summary;
  const rows: [ReactNode, string, string | null][] = [
    [<User key="u" />, t("ob.s1"), s.valid ? t("ob.profile", { age: s.nums.age, h: s.nums.heightCm, w: s.nums.weightKg }) : null],
    [<Target key="t" />, t("ob.goal"), s.goal ? t(`ob.g.${s.goal}` as MessageKey) : null],
    [<Activity key="a" />, t("ob.level"), s.tier ? t(`ob.t.${s.tier}` as MessageKey) : null],
    [<Dumbbell key="d" />, t("ob.gear"), s.gear.length ? s.gear.map((g) => t(`ob.e.${g}` as MessageKey)).join(", ") : null],
    [<CalendarDays key="c" />, t("ob.days"), step >= 2 ? t("ob.daysVal", { n: s.days }) : null],
    [<ShieldCheck key="s" />, t("ob.avoid"), step >= 3 ? (s.areas.length ? s.areas.map((a) => t(`ob.i.${a}` as MessageKey)).join(", ") : t("ob.noInjury")) : null],
  ];
  return (
    <aside className="relative hidden overflow-hidden bg-ink text-bone lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:gap-8 lg:p-10 xl:p-12">
      <DarkBackdrop />
      <div className="relative"><Link href="/"><Logo dark /></Link></div>

      <div className="relative">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-white/80">
          <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden />{t("ob.tag")}
        </span>
        <h2 className="mt-5 font-display text-4xl font-bold leading-[1.05] tracking-tight">{t("ob.panelTitle")}</h2>
        <p className="mt-3 max-w-sm text-white/60">{t("ob.panelText")}</p>
      </div>

      {/* steps */}
      <ol className="relative grid gap-1">
        {STEPS.map(([name, desc], i) => {
          const done = i < step, current = i === step;
          return (
            <li key={name}>
              <button type="button" onClick={() => onStep(i)} disabled={!done} aria-current={current ? "step" : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${current ? "bg-white/10" : done ? "hover:bg-white/5" : ""}`}>
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${done ? "bg-lime text-ink" : current ? "bg-ember text-ink" : "border border-white/20 text-white/50"}`}>
                  {done ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
                </span>
                <span>
                  <span className={`block text-sm font-semibold ${current || done ? "text-white" : "text-white/50"}`}>{t(name)}</span>
                  <span className="block text-xs text-white/45">{t(desc)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {/* live summary */}
      <div className="relative mt-auto rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur">
        <p className="eyebrow text-white/50">{t("ob.summary")}</p>
        <ul className="mt-3 grid gap-2.5 text-sm">
          {rows.map(([icon, label, value]) => (
            <li key={label} className="flex items-center gap-3">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg [&>svg]:h-3.5 [&>svg]:w-3.5 ${value ? "bg-ember/20 text-ember" : "bg-white/5 text-white/30"}`} aria-hidden>{icon}</span>
              <span className="min-w-0 flex-1 truncate">
                {value ? <span className="text-white">{value}</span> : <span className="text-white/35">{label}</span>}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

"use client";
// Profile: edit the name and the onboarding answers (PATCH /api/users/me) and change the password
// (PUT /api/users/me/password). Front-end checks come from lib/validation.ts, the backend repeats them.
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { AlertCircle, Check, Eye, EyeOff, KeyRound, Loader2, Lock, Mail, Ruler, Scale, Undo2, User as UserIcon } from "lucide-react";
import { api, ApiError } from "@/lib/apiClient";
import { useAuth } from "@/lib/authContext";
import { useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n/messages";
import { checkAge, checkConfirm, checkHeight, checkName, checkNewPassword, checkWeight, ONBOARDING_LIMITS, parseNum } from "@/lib/validation";
import { Avatar, displayName } from "@/components/profile";
import { AREAS, Bars, Chip, Choice, ErrorText, GEAR, GOALS, Group, NumField, TIERS } from "@/components/profile-fields";
import type { Equipment, Goal, Tier, User } from "@/types";

type Form = {
  fullName: string; age: string; heightCm: string; weightKg: string;
  goal: Goal | null; experienceLevel: Tier | null; availableEquipment: Equipment[]; daysPerWeek: number; injuryContraindications: string[];
};
type Field = keyof Form;

const str = (n: number | null | undefined) => (n == null ? "" : String(n));
const fromUser = (u: User): Form => ({
  fullName: u.fullName ?? "", age: str(u.age), heightCm: str(u.heightCm), weightKg: str(u.weightKg),
  goal: u.goal ?? null, experienceLevel: u.experienceLevel ?? null, availableEquipment: u.availableEquipment ?? [],
  daysPerWeek: u.daysPerWeek ?? 3, injuryContraindications: u.injuryContraindications ?? [],
});
const same = (a: unknown, b: unknown) => JSON.stringify(Array.isArray(a) ? [...a].sort() : a) === JSON.stringify(Array.isArray(b) ? [...b].sort() : b);
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export default function ProfilePage() {
  const { user, setProfile } = useAuth();
  const { t } = useI18n();
  if (!user) return <div className="mx-auto max-w-3xl"><div className="h-40 animate-pulse rounded-xl bg-white" /></div>;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-4">
        <Avatar user={user} />
        <div className="min-w-0">
          <p className="eyebrow text-ember">{t("pr.title")}</p>
          <h1 className="truncate font-display text-3xl font-bold">{displayName(user)}</h1>
          <p className="text-sm text-steel">{t("pr.sub")}</p>
        </div>
      </div>
      {/* keyed by user id, so the form starts from the loaded profile */}
      <ProfileForm key={user.id} user={user} onSaved={setProfile} />
      <PasswordForm email={user.email} />
    </div>
  );
}

function ProfileForm({ user, onSaved }: { user: User; onSaved: (u: User) => void }) {
  const { t } = useI18n();
  const [saved, setSaved] = useState<Form>(() => fromUser(user));
  const [form, setForm] = useState<Form>(saved);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [tried, setTried] = useState(false);
  const [server, setServer] = useState<Partial<Record<Field | "form", string>>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const changed = useMemo(() => (Object.keys(form) as Field[]).filter((k) => !same(form[k], saved[k])), [form, saved]);
  const local: Partial<Record<Field, string | null>> = {
    fullName: checkName(form.fullName),
    age: checkAge(form.age),
    heightCm: checkHeight(form.heightCm),
    weightKg: checkWeight(form.weightKg),
    goal: form.goal ? null : "GOAL_REQUIRED",
    experienceLevel: form.experienceLevel ? null : "LEVEL_REQUIRED",
    availableEquipment: form.availableEquipment.length ? null : "EQUIPMENT_REQUIRED",
    daysPerWeek: form.daysPerWeek >= ONBOARDING_LIMITS.days.min && form.daysPerWeek <= ONBOARDING_LIMITS.days.max ? null : "DAYS_RANGE",
  };
  const errorFor = (f: Field) => {
    const code = server[f] ?? local[f];
    return code && (tried || touched[f] || server[f]) ? t(`v.${code}` as MessageKey) : undefined;
  };
  function set<K extends Field>(k: K, v: Form[K]) {
    setForm((f) => ({ ...f, [k]: v }));
    setServer((s) => (s[k] || s.form ? { ...s, [k]: undefined, form: undefined } : s));
    setDone(false);
  }

  // warn before leaving the page with unsaved changes
  useEffect(() => {
    if (!changed.length) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [changed.length]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !changed.length) return;
    const bad = (Object.keys(local) as Field[]).find((f) => local[f]);
    if (bad) {
      setTried(true);
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-field="${bad}"]`)?.focus());
      return;
    }
    const body: Record<string, unknown> = {};
    for (const k of changed) {
      body[k] = k === "age" || k === "heightCm" || k === "weightKg" ? parseNum(form[k]) : k === "fullName" ? form.fullName.trim().replace(/\s+/g, " ") : form[k];
    }
    setBusy(true);
    setServer({});
    try {
      const r = await api<{ user: User }>("/api/users/me", { method: "PATCH", body: JSON.stringify(body) });
      const next = fromUser(r.user);
      setSaved(next);
      setForm(next);
      setTouched({});
      setTried(false);
      onSaved(r.user);
      setDone(true);
    } catch (err) {
      const ae = err instanceof ApiError ? err : null;
      if (ae?.fields && Object.keys(ae.fields).length) setServer(ae.fields as Partial<Record<Field, string>>);
      else setServer({ form: ae?.code === "NETWORK" ? "NETWORK" : ae?.status === 401 ? "UNAUTHORIZED" : "SERVER" });
    } finally {
      setBusy(false);
    }
  }

  const onboarded = !!(user.goal && user.experienceLevel);

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <Section icon={<UserIcon />} title={t("pr.account")}>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="pr-name" className="mb-1.5 block text-sm font-semibold">{t("pr.name")}</label>
            <input id="pr-name" data-field="fullName" className={`field ${errorFor("fullName") ? "border-rust" : ""}`} value={form.fullName} autoComplete="name" maxLength={80}
              aria-invalid={!!errorFor("fullName")} onChange={(e) => set("fullName", e.target.value)} onBlur={() => setTouched((x) => ({ ...x, fullName: true }))} />
            {errorFor("fullName") && <ErrorText>{errorFor("fullName")}</ErrorText>}
          </div>
          <div>
            <label htmlFor="pr-email" className="mb-1.5 block text-sm font-semibold">{t("pr.email")}</label>
            <div className="flex items-center gap-2 rounded-md border border-line bg-bone px-3 py-3 text-steel">
              <Mail className="h-4 w-4 shrink-0" aria-hidden /><span id="pr-email" className="truncate">{user.email}</span>
              <Lock className="ml-auto h-3.5 w-3.5 shrink-0" aria-hidden />
            </div>
            <p className="mt-1.5 text-xs text-steel">{t("pr.emailNote")}</p>
          </div>
        </div>
      </Section>

      {!onboarded && <p className="rounded-xl border border-ember/40 bg-ember/5 p-4 text-sm">{t("pr.notOnboarded")}</p>}

      <Section icon={<Scale />} title={t("ob.s1")}>
        <div className="grid gap-5 sm:grid-cols-3">
          {([["age", "ob.age", t("ob.years"), <UserIcon key="u" />, "25", "numeric"],
            ["heightCm", "ob.height", "cm", <Ruler key="r" />, "175", "decimal"],
            ["weightKg", "ob.weight", "kg", <Scale key="s" />, "70", "decimal"]] as const).map(([f, label, unit, icon, ph, mode]) => (
            <NumField key={f} label={t(label)} unit={unit} icon={icon} placeholder={ph} inputMode={mode}
              value={form[f]} error={errorFor(f)} valid={!local[f]} field={f}
              onChange={(v) => set(f, v)} onBlur={() => setTouched((x) => ({ ...x, [f]: true }))} />
          ))}
        </div>
      </Section>

      <Section icon={<KeyRound />} title={t("pr.training")}>
        <Group label={t("ob.goal")} error={errorFor("goal")}>
          <div className="grid gap-3 sm:grid-cols-2">
            {GOALS.map(([g, icon], i) => (
              <Choice key={g} selected={form.goal === g} icon={icon} title={t(`ob.g.${g}` as MessageKey)} desc={t(`ob.g.${g}.d` as MessageKey)}
                field={i === 0 ? "goal" : undefined} onClick={() => set("goal", g)} />
            ))}
          </div>
        </Group>
        <Group label={t("ob.level")} error={errorFor("experienceLevel")}>
          <div className="grid gap-3 sm:grid-cols-3">
            {TIERS.map((v, i) => (
              <Choice key={v} selected={form.experienceLevel === v} compact icon={<Bars n={i + 1} />} title={t(`ob.t.${v}` as MessageKey)} desc={t(`ob.t.${v}.d` as MessageKey)}
                field={i === 0 ? "experienceLevel" : undefined} onClick={() => set("experienceLevel", v)} />
            ))}
          </div>
        </Group>
        <Group label={t("ob.gear")} error={errorFor("availableEquipment")}
          action={<button type="button" className="text-sm font-semibold text-ember-deep hover:underline"
            onClick={() => set("availableEquipment", form.availableEquipment.length === GEAR.length ? [] : GEAR.map(([g]) => g))}>
            {form.availableEquipment.length === GEAR.length ? t("ob.clear") : t("ob.all")}</button>}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {GEAR.map(([g, icon], i) => (
              <Choice key={g} selected={form.availableEquipment.includes(g)} multi icon={icon} title={t(`ob.e.${g}` as MessageKey)}
                field={i === 0 ? "availableEquipment" : undefined} onClick={() => set("availableEquipment", toggle(form.availableEquipment, g))} />
            ))}
          </div>
        </Group>
        <Group label={t("ob.days")} error={errorFor("daysPerWeek")}>
          <div className="grid grid-cols-5 gap-2 rounded-xl border border-line bg-white p-1.5">
            {[2, 3, 4, 5, 6].map((n) => (
              <button key={n} type="button" aria-pressed={form.daysPerWeek === n} onClick={() => set("daysPerWeek", n)}
                className={`rounded-lg py-2.5 text-sm font-semibold transition ${form.daysPerWeek === n ? "bg-ink text-bone shadow-sm" : "text-steel hover:bg-bone hover:text-ink"}`}>
                {n}
              </button>
            ))}
          </div>
        </Group>
        <Group label={<>{t("ob.avoid")} <span className="font-normal text-steel">({t("ob.optional")})</span></>}>
          <div className="flex flex-wrap gap-2">
            <Chip selected={form.injuryContraindications.length === 0} onClick={() => set("injuryContraindications", [])}>{t("ob.noInjury")}</Chip>
            {AREAS.map((a) => (
              <Chip key={a} selected={form.injuryContraindications.includes(a)} onClick={() => set("injuryContraindications", toggle(form.injuryContraindications, a))}>
                {t(`ob.i.${a}` as MessageKey)}
              </Chip>
            ))}
          </div>
        </Group>
        <p className="mt-6 rounded-lg bg-bone p-3 text-xs leading-relaxed text-steel">{t("pr.planNote")}</p>
      </Section>

      {/* save bar: sticks to the bottom (above the mobile tab bar) while there are changes */}
      <div className={`sticky bottom-20 z-20 md:bottom-4 ${changed.length || server.form || done ? "" : "hidden"}`}>
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-ink px-4 py-3 text-bone shadow-lg">
          <p role="status" className="min-w-0 flex-1 text-sm">
            {server.form ? <span className="flex items-center gap-1.5 text-[#ff9a73]"><AlertCircle className="h-4 w-4" aria-hidden />{t(`v.${server.form}` as MessageKey)}</span>
              : done && !changed.length ? <span className="flex items-center gap-1.5"><Check className="h-4 w-4 text-lime" aria-hidden />{t("pr.saved")}</span>
              : t("pr.unsaved", { n: changed.length })}
          </p>
          {changed.length > 0 && (
            <button type="button" onClick={() => { setForm(saved); setServer({}); setTouched({}); setTried(false); }} disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-white/80 hover:bg-white/10 hover:text-white">
              <Undo2 className="h-4 w-4" aria-hidden />{t("pr.reset")}
            </button>
          )}
          {changed.length > 0 && (
            <button type="submit" className="btn-ember py-2" disabled={busy}>
              {busy ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t("pr.saving")}</> : t("pr.save")}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

function PasswordForm({ email }: { email: string }) {
  const { t } = useI18n();
  const empty = { currentPassword: "", newPassword: "", confirm: "" };
  const [v, setV] = useState(empty);
  const [show, setShow] = useState(false);
  const [tried, setTried] = useState(false);
  const [server, setServer] = useState<Partial<Record<keyof typeof empty | "form", string>>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const local = {
    currentPassword: v.currentPassword ? null : "CURRENT_PASSWORD_REQUIRED",
    newPassword: checkNewPassword(v.newPassword, email) ?? (v.newPassword && v.newPassword === v.currentPassword ? "PASSWORD_SAME" : null),
    confirm: checkConfirm(v.newPassword, v.confirm),
  };
  const errorFor = (f: keyof typeof empty) => {
    const code = server[f] ?? (tried ? local[f] : null);
    return code ? t(`v.${code}` as MessageKey) : undefined;
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setDone(false);
    const bad = (Object.keys(local) as (keyof typeof empty)[]).find((f) => local[f]);
    if (bad) { setTried(true); document.getElementById(`pw-${bad}`)?.focus(); return; }
    setBusy(true);
    setServer({});
    try {
      await api("/api/users/me/password", { method: "PUT", body: JSON.stringify({ currentPassword: v.currentPassword, newPassword: v.newPassword }) });
      setV(empty);
      setTried(false);
      setDone(true);
    } catch (err) {
      const ae = err instanceof ApiError ? err : null;
      if (ae?.fields && Object.keys(ae.fields).length) setServer(ae.fields);
      else setServer({ form: ae?.code === "RATE_LIMITED" ? "RATE_LIMITED" : ae?.code === "NETWORK" ? "NETWORK" : "SERVER" });
    } finally {
      setBusy(false);
    }
  }

  const fields: [keyof typeof empty, MessageKey, string][] = [
    ["currentPassword", "pr.current", "current-password"], ["newPassword", "pr.new", "new-password"], ["confirm", "pr.confirm", "new-password"],
  ];
  return (
    <form onSubmit={submit} noValidate>
      <Section icon={<Lock />} title={t("pr.password")}
        action={<button type="button" onClick={() => setShow(!show)} className="inline-flex items-center gap-1.5 text-sm font-medium text-steel hover:text-ink" aria-pressed={show}>
          {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}{show ? t("pr.hide") : t("pr.show")}</button>}>
        <div className="grid gap-5 sm:grid-cols-3">
          {fields.map(([f, label, ac]) => (
            <div key={f}>
              <label htmlFor={`pw-${f}`} className="mb-1.5 block text-sm font-semibold">{t(label)}</label>
              <input id={`pw-${f}`} type={show ? "text" : "password"} autoComplete={ac} maxLength={200} value={v[f]}
                className={`field ${errorFor(f) ? "border-rust" : ""}`} aria-invalid={!!errorFor(f)}
                onChange={(e) => { setV((x) => ({ ...x, [f]: e.target.value })); setServer((s) => ({ ...s, [f]: undefined, form: undefined })); setDone(false); }} />
              {errorFor(f) && <ErrorText>{errorFor(f)}</ErrorText>}
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-steel">{t("pr.pwRules")}</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn" disabled={busy}>
            {busy ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t("pr.saving")}</> : t("pr.pwSave")}
          </button>
          {done && <p role="status" className="flex items-center gap-1.5 text-sm font-medium text-mint"><Check className="h-4 w-4" aria-hidden />{t("pr.pwDone")}</p>}
          {server.form && <p role="alert" className="flex items-center gap-1.5 text-sm text-rust"><AlertCircle className="h-4 w-4" aria-hidden />{t(`v.${server.form}` as MessageKey)}</p>}
        </div>
      </Section>
    </form>
  );
}

function Section({ icon, title, action, children }: { icon: ReactNode; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold [&>svg]:h-5 [&>svg]:w-5 [&>svg]:text-ember">{icon}{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

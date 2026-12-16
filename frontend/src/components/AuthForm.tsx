"use client";
// Log in / Create account. Same rules as the backend (lib/validation.ts ↔ auth.routes.ts):
// errors show under each field after it is left or after a submit, and server answers
// (EMAIL_TAKEN, INVALID_CREDENTIALS, RATE_LIMITED …) come back translated in place.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft, ArrowRight, Check, Dumbbell, Eye, EyeOff, Lock, Mail, ShieldCheck, Trophy, User } from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { ApiError } from "@/lib/apiClient";
import { LanguageToggle, useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n/messages";
import {
  checkConfirm, checkEmail, checkName, checkNewPassword, passwordRules, passwordScore, type FieldErrors,
} from "@/lib/validation";

const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";
type Field = "fullName" | "email" | "password" | "confirm" | "consent";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const reg = mode === "register";
  const { login, register, user, loading } = useAuth();
  const { t } = useI18n();
  const router = useRouter();

  const [v, setV] = useState({ fullName: "", email: "", password: "", confirm: "" });
  const [consent, setConsent] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const refs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});
  const submitting = useRef(false); // set while this form signs in, so the redirect below does not race it

  // opened while already signed in: no need to see this page
  useEffect(() => { if (!loading && user && !DEMO && !submitting.current) router.replace("/dashboard"); }, [loading, user, router]);

  const local: FieldErrors = reg
    ? {
        fullName: checkName(v.fullName) ?? undefined,
        email: checkEmail(v.email) ?? undefined,
        password: checkNewPassword(v.password, v.email) ?? undefined,
        confirm: checkConfirm(v.password, v.confirm) ?? undefined,
        consent: consent ? undefined : "CONSENT_REQUIRED",
      }
    : {
        email: checkEmail(v.email) ?? undefined,
        password: v.password ? undefined : "PASSWORD_REQUIRED",
      };
  const order: Field[] = reg ? ["fullName", "email", "password", "confirm", "consent"] : ["email", "password"];
  const shown = (f: Field) => server[f] ?? ((touched[f] || submitted) ? local[f] : undefined);
  const msg = (code?: string) => (code ? t(`v.${code}` as MessageKey) : undefined);

  function change(f: Exclude<Field, "consent">, value: string) {
    setV((p) => ({ ...p, [f]: value }));
    if (server[f] || server.form) setServer((s) => ({ ...s, [f]: undefined, form: undefined }));
  }
  const blur = (f: Field) => () => setTouched((p) => ({ ...p, [f]: true }));
  const capsCheck = (e: React.KeyboardEvent) => setCaps(e.getModifierState?.("CapsLock") ?? false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    setServer({});
    const firstBad = order.find((f) => local[f]);
    if (firstBad) { refs.current[firstBad]?.focus(); return; }
    setBusy(true);
    submitting.current = true;
    try {
      if (reg) {
        await register(v.email.trim(), v.password, v.fullName.trim().replace(/\s+/g, " "));
        router.push("/onboarding");
      } else {
        await login(v.email.trim(), v.password);
        router.push("/dashboard");
      }
    } catch (err) {
      submitting.current = false;
      const ae = err instanceof ApiError ? err : null;
      const fields = (ae?.fields ?? {}) as FieldErrors;
      if (Object.keys(fields).length) {
        setServer(fields);
        const f = order.find((k) => fields[k]);
        if (f) refs.current[f]?.focus();
      } else {
        const code = ae?.code === "INVALID_CREDENTIALS" || ae?.code === "RATE_LIMITED" || ae?.code === "NETWORK" ? ae.code
          : ae?.status === 401 ? "INVALID_CREDENTIALS" : ae?.status === 429 ? "RATE_LIMITED" : "SERVER";
        setServer({ form: code });
      }
    } finally {
      setBusy(false);
    }
  }

  const anyShown = submitted && order.some((f) => shown(f));
  const score = passwordScore(v.password);
  const rules = passwordRules(v.password);

  return (
    <main className="min-h-screen bg-bone lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <BrandPanel />

      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-steel hover:text-ink lg:hidden">
            <Logo small />
          </Link>
          <Link href="/" className="hidden items-center gap-1 text-sm font-medium text-steel hover:text-ink lg:inline-flex">
            <ArrowLeft className="h-4 w-4" aria-hidden />{t("auth.home")}
          </Link>
          <LanguageToggle />
        </header>

        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
          <p className="eyebrow text-ember">{reg ? t("auth.submitRegister") : t("auth.submitLogin")}</p>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight">{reg ? t("auth.registerTitle") : t("auth.loginTitle")}</h1>
          <p className="mt-2 text-steel">{reg ? t("auth.registerSub") : t("auth.loginSub")}</p>

          {DEMO && (
            <p className="mt-5 rounded-lg border border-dashed border-steel/40 bg-white/60 px-3 py-2 text-xs text-steel">{t("auth.demo")}</p>
          )}

          {server.form && (
            <div role="alert" className="animate-pop mt-5 flex items-start gap-2.5 rounded-lg border border-rust/30 bg-rust/5 px-3.5 py-3 text-sm text-rust">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{msg(server.form)}
            </div>
          )}
          {anyShown && !server.form && (
            <p className="sr-only" role="alert">{t("auth.fix")}</p>
          )}

          <form onSubmit={submit} noValidate className="mt-7 space-y-4">
            {reg && (
              <TextField
                label={t("auth.name")} icon={<User />} error={msg(shown("fullName"))} valid={touched.fullName && !local.fullName}
                inputRef={(el) => { refs.current.fullName = el; }}
                input={{ type: "text", autoComplete: "name", placeholder: t("auth.namePh"), maxLength: 60, value: v.fullName,
                  onChange: (e) => change("fullName", e.target.value), onBlur: blur("fullName") }}
              />
            )}
            <TextField
              label={t("auth.email")} icon={<Mail />} error={msg(shown("email"))} valid={touched.email && !local.email && !server.email}
              inputRef={(el) => { refs.current.email = el; }}
              input={{ type: "email", inputMode: "email", autoComplete: "email", autoCapitalize: "none", spellCheck: false,
                placeholder: t("auth.emailPh"), maxLength: 254, value: v.email, onChange: (e) => change("email", e.target.value), onBlur: blur("email") }}
              extra={server.email === "EMAIL_TAKEN" && <Link href="/login" className="font-semibold text-cobalt underline-offset-2 hover:underline">{t("auth.toLogin")} →</Link>}
            />
            <TextField
              label={t("auth.password")} icon={<Lock />} error={msg(shown("password"))}
              inputRef={(el) => { refs.current.password = el; }}
              input={{ type: show ? "text" : "password", autoComplete: reg ? "new-password" : "current-password",
                placeholder: reg ? t("auth.passwordPhNew") : t("auth.passwordPhLogin"), maxLength: 72, value: v.password,
                onChange: (e) => change("password", e.target.value), onBlur: blur("password"), onKeyUp: capsCheck, onKeyDown: capsCheck }}
              right={
                <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? t("auth.hide") : t("auth.show")} aria-pressed={show}
                  className="grid h-9 w-9 place-items-center rounded-md text-steel transition hover:bg-bone hover:text-ink">
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
              extra={caps && <span className="font-semibold text-rust">⇪ {t("auth.capsLock")}</span>}
            />

            {reg && v.password && (
              <div className="-mt-1 space-y-2" aria-live="polite">
                <div className="flex items-center gap-2">
                  <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden>
                    {[1, 2, 3, 4].map((i) => (
                      <span key={i} className={`h-1.5 rounded-full transition-colors ${i <= score ? ["", "bg-rust", "bg-ember", "bg-[#9bc22a]", "bg-mint"][score] : "bg-line"}`} />
                    ))}
                  </div>
                  <span className="w-20 text-right text-xs font-semibold text-steel">{score > 0 && t("auth.strength", { s: t(`auth.s${score}` as MessageKey) })}</span>
                </div>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  {([["length", rules.length], ["letter", rules.letter], ["number", rules.number]] as const).map(([k, ok]) => (
                    <li key={k} className={`inline-flex items-center gap-1 ${ok ? "text-mint" : "text-steel"}`}>
                      <span className={`grid h-3.5 w-3.5 place-items-center rounded-full ${ok ? "bg-mint text-white" : "border border-steel/40"}`}>{ok && <Check className="h-2.5 w-2.5" strokeWidth={3} />}</span>
                      {t(`auth.rule.${k}` as MessageKey)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {reg && (
              <TextField
                label={t("auth.confirm")} icon={<Lock />} error={msg(shown("confirm"))} valid={touched.confirm && !local.confirm}
                inputRef={(el) => { refs.current.confirm = el; }}
                input={{ type: show ? "text" : "password", autoComplete: "new-password", placeholder: t("auth.confirmPh"), maxLength: 72,
                  value: v.confirm, onChange: (e) => change("confirm", e.target.value), onBlur: blur("confirm") }}
              />
            )}

            {reg && (
              <div>
                <label className={`flex cursor-pointer gap-3 rounded-lg border bg-white p-3.5 text-sm leading-relaxed text-steel transition ${shown("consent") ? "border-rust" : consent ? "border-ink/30" : "border-line"}`}>
                  <input ref={(el) => { refs.current.consent = el; }} type="checkbox" checked={consent}
                    onChange={(e) => { setConsent(e.target.checked); setTouched((p) => ({ ...p, consent: true })); }}
                    aria-invalid={!!shown("consent")} aria-describedby={shown("consent") ? "consent-err" : undefined}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#15181c]" />
                  <span>{t("auth.consent")}</span>
                </label>
                {shown("consent") && <p id="consent-err" className="mt-1.5 flex items-center gap-1 text-xs font-medium text-rust"><AlertCircle className="h-3.5 w-3.5" aria-hidden />{msg(shown("consent"))}</p>}
              </div>
            )}

            <button className="btn group w-full py-3.5 text-base" disabled={busy} aria-busy={busy}>
              {busy ? (
                <><span className="h-4 w-4 animate-spin rounded-full border-2 border-bone/30 border-t-bone" aria-hidden />{t("auth.wait")}</>
              ) : (
                <>{reg ? t("auth.submitRegister") : t("auth.submitLogin")}<ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden /></>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-steel">
            {reg ? t("auth.toLoginQ") : t("auth.toRegisterQ")}{" "}
            <Link className="font-semibold text-cobalt underline-offset-2 hover:underline" href={reg ? "/login" : "/register"}>{reg ? t("auth.toLogin") : t("auth.toRegister")}</Link>
          </p>
          <p className="mt-8 flex items-center justify-center gap-1.5 text-xs text-steel/80"><ShieldCheck className="h-3.5 w-3.5" aria-hidden />{t("auth.secure")}</p>
        </div>
      </section>
    </main>
  );
}

function TextField({ label, icon, error, valid, input, inputRef, right, extra }: {
  label: string; icon: ReactNode; error?: string; valid?: boolean;
  input: React.InputHTMLAttributes<HTMLInputElement>; inputRef: (el: HTMLInputElement | null) => void;
  right?: ReactNode; extra?: ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>
      <div className={`flex items-center rounded-lg border bg-white transition focus-within:ring-2 ${error ? "border-rust focus-within:ring-rust/20" : "border-line focus-within:border-cobalt focus-within:ring-cobalt/20"}`}>
        <span className={`pl-3.5 [&>svg]:h-4 [&>svg]:w-4 ${error ? "text-rust" : "text-steel"}`} aria-hidden>{icon}</span>
        <input id={id} ref={inputRef} {...input} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined}
          className="min-w-0 flex-1 bg-transparent px-3 py-3 text-base outline-none placeholder:text-steel/50 focus-visible:outline-none" />
        {valid && !error && !right && <Check className="mr-3.5 h-4 w-4 text-mint" aria-hidden />}
        {right && <span className="pr-1.5">{right}</span>}
      </div>
      {(error || extra) && (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
          {error ? <p id={`${id}-err`} className="flex items-center gap-1 font-medium text-rust"><AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />{error}</p> : <span />}
          {extra}
        </div>
      )}
    </div>
  );
}

function Logo({ small = false, dark = false }: { small?: boolean; dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display font-bold ${small ? "text-lg" : "text-xl"} ${dark ? "text-bone" : "text-ink"}`}>
      <span className={`grid place-items-center rounded-lg ${dark ? "bg-ember text-ink" : "bg-ink text-ember"} ${small ? "h-7 w-7" : "h-9 w-9"}`}>
        <Dumbbell className={small ? "h-3.5 w-3.5" : "h-4 w-4"} />
      </span>
      Algorhythm
    </span>
  );
}

/** Left half on large screens: brand, a small preview of the app and three promises. */
function BrandPanel() {
  const { t } = useI18n();
  const bars = [38, 52, 47, 61, 58, 72, 69, 84];
  return (
    <aside className="relative hidden overflow-hidden bg-ink text-bone lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-between lg:gap-8 lg:p-10 xl:p-12">
      <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-ember/25 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-cobalt/25 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:44px_44px]" aria-hidden />

      <div className="relative"><Link href="/"><Logo dark /></Link></div>

      <div className="relative max-w-lg">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-white/80">
          <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden />{t("auth.tag")}
        </span>
        <h2 className="mt-5 font-display text-[2.6rem] font-bold leading-[1.04] tracking-tight xl:text-5xl">{t("auth.heroTitle")}</h2>
        <p className="mt-5 max-w-md text-base leading-relaxed text-white/65">{t("auth.heroText")}</p>

        {/* preview card */}
        <div className="mt-8 grid max-w-md grid-cols-[1.25fr_1fr] gap-3" aria-hidden>
          <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
            <p className="text-xs text-white/55">{t("auth.cardLift")}</p>
            <div className="mt-3 flex items-end justify-between gap-2">
              <div>
                <p className="text-[11px] text-white/45">{t("auth.cardLast")}</p>
                <p className="font-display text-lg font-semibold text-white/60">60 kg × 10</p>
              </div>
              <ArrowRight className="mb-1.5 h-4 w-4 text-white/35" />
              <div className="text-right">
                <p className="text-[11px] text-ember">{t("auth.cardThis")}</p>
                <p className="font-display text-2xl font-bold">62.5 kg</p>
              </div>
            </div>
            <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-lime px-2 py-0.5 text-[11px] font-bold text-ink"><Trophy className="h-3 w-3" />{t("auth.cardPr")}</span>
          </div>
          <div className="flex flex-col rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
            <p className="text-xs text-white/55">{t("auth.cardWeek")}</p>
            <div className="mt-auto flex h-20 items-end gap-1 pt-3">
              {bars.map((h, i) => (
                <span key={i} className={`flex-1 rounded-sm ${i === bars.length - 1 ? "bg-ember" : "bg-white/20"}`} style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
        </div>
      </div>

      <ul className="relative grid max-w-lg gap-3 text-sm text-white/80">
        {(["auth.f1", "auth.f2", "auth.f3"] as const).map((k) => (
          <li key={k} className="flex items-center gap-3">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-white/10"><Check className="h-3.5 w-3.5 text-lime" /></span>{t(k)}
          </li>
        ))}
      </ul>
    </aside>
  );
}

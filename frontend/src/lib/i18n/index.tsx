"use client";
// Tiny two-language (EN/TR) layer. No library needed: a context holds the language,
// it is saved in localStorage, and t("key", { vars }) returns the string.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { en, tr, type MessageKey } from "./messages";

export type Lang = "en" | "tr";
const STORAGE_KEY = "algorhythm.lang";
const DICT: Record<Lang, Record<MessageKey, string>> = { en, tr };

interface I18n {
  lang: Lang;
  setLang(l: Lang): void;
  t(key: MessageKey, vars?: Record<string, string | number>): string;
  /** Translate a dynamic key such as `m.${muscle}`; falls back to the raw value. */
  tk(key: string, fallback?: string): string;
  num(n: number, digits?: number): string;
  date(iso: string, opts?: Intl.DateTimeFormatOptions): string;
  locale: string;
}

const Ctx = createContext<I18n | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    // ?lang=en|tr in the address wins (handy for demos and shared links) and is remembered
    const fromUrl = new URLSearchParams(location.search).get("lang");
    if (fromUrl === "tr" || fromUrl === "en") { try { localStorage.setItem(STORAGE_KEY, fromUrl); } catch { /* ignore */ } }
    const saved = (fromUrl ?? localStorage.getItem(STORAGE_KEY)) as Lang | null;
    const initial: Lang = saved === "tr" || saved === "en" ? saved : navigator.language.toLowerCase().startsWith("tr") ? "tr" : "en";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the saved choice once after hydration
    setLangState(initial);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem(STORAGE_KEY, l); } catch { /* ignore */ }
  }, []);

  const value = useMemo<I18n>(() => {
    const dict = DICT[lang];
    const locale = lang === "tr" ? "tr-TR" : "en-GB";
    const fill = (s: string, vars?: Record<string, string | number>) =>
      vars ? s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) : s;
    return {
      lang, setLang, locale,
      t: (key, vars) => fill(dict[key] ?? en[key] ?? key, vars),
      tk: (key, fallback) => (dict as Record<string, string>)[key] ?? fallback ?? key.split(".").slice(1).join("."),
      num: (n, digits = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(n),
      date: (iso, opts = { day: "numeric", month: "short" }) => new Date(iso).toLocaleDateString(locale, opts),
    };
  }, [lang, setLang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n must be used inside <LangProvider>");
  return v;
}

export function LanguageToggle({ className = "" }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div role="group" aria-label={t("lang.switch")} className={`inline-flex overflow-hidden rounded-full border border-line bg-white text-xs font-bold ${className}`}>
      {(["tr", "en"] as Lang[]).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={`px-3 py-1.5 transition ${lang === l ? "bg-ink text-bone" : "text-steel hover:text-ink"}`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

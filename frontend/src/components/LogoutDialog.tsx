"use client";
// Asks before logging out. Esc or a click outside cancels; "Cancel" has the focus first.
import { useEffect, useRef, useState } from "react";
import { Loader2, LogOut } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export default function LogoutDialog({ onCancel, onConfirm }: { onCancel(): void; onConfirm(): void }) {
  const { t } = useI18n();
  const cancel = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    cancel.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); back?.focus(); };
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 sm:items-center sm:p-4" onClick={onCancel}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="logout-title" aria-describedby="logout-text" onClick={(e) => e.stopPropagation()}
        className="animate-pop w-full max-w-sm rounded-t-2xl bg-white p-6 text-center sm:rounded-2xl">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-rust/10 text-rust" aria-hidden><LogOut className="h-5 w-5" /></span>
        <h2 id="logout-title" className="mt-4 font-display text-xl font-bold">{t("lo.title")}</h2>
        <p id="logout-text" className="mt-1.5 text-sm text-steel">{t("lo.text")}</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button ref={cancel} type="button" onClick={onCancel} className="btn-ghost bg-white" disabled={busy}>{t("lo.cancel")}</button>
          <button type="button" disabled={busy} onClick={() => { setBusy(true); onConfirm(); }}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-rust px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#a3360a] active:scale-[.98] disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <LogOut className="h-4 w-4" aria-hidden />}{t("lo.confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}

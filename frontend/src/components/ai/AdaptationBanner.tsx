"use client";
// FR6: one suggestion from the feedback loop. Nothing changes until the user approves it.
import { useState } from "react";
import { ChevronDown, Loader2, Sparkles } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export default function AdaptationBanner({ message, why, busy, onApprove, onDismiss }: {
  message: string; why?: string; busy?: boolean; onApprove(): void; onDismiss(): void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <div role="status" className="rounded-xl border border-ember/40 bg-white p-4">
      <p className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-ember" aria-hidden />{t("b.title")}</p>
      <p className="mt-1 text-sm text-steel">{message}</p>
      {why && (
        <>
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-steel hover:text-ink">
            {t("ai.why")}<ChevronDown className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {open && <p className="mt-1 rounded-md bg-bone px-3 py-2 text-xs text-steel">{why}</p>}
        </>
      )}
      <div className="mt-4 flex gap-3">
        <button type="button" className="btn" onClick={onApprove} disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{t("b.approve")}
        </button>
        <button type="button" className="btn-ghost" onClick={onDismiss} disabled={busy}>{t("b.dismiss")}</button>
      </div>
    </div>
  );
}

"use client";
import { Sparkles } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export default function AdaptationBanner({ message, onApprove, onDismiss }: { message: string; onApprove(): void; onDismiss(): void }) {
  const { t } = useI18n();
  return (
    <div role="status" className="rounded-xl border border-rust/40 bg-white p-4">
      <p className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-ember" aria-hidden />{t("b.title")}</p>
      <p className="mt-1 text-sm text-steel">{message}</p>
      <div className="mt-4 flex gap-3">
        <button className="btn" onClick={onApprove}>{t("b.approve")}</button>
        <button className="btn-ghost" onClick={onDismiss}>{t("b.dismiss")}</button>
      </div>
    </div>
  );
}

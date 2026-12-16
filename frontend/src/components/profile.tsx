"use client";
// The signed-in user's avatar and profile summary (data from GET /api/users/me via authContext).
import Link from "next/link";
import { Activity, ArrowRight, Pencil, CalendarDays, Dumbbell, ShieldCheck, Target, User as UserIcon } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n/messages";
import type { User } from "@/types";

export const displayName = (u: User | null) => u?.fullName?.trim() || u?.email?.split("@")[0] || "";
export const firstName = (u: User | null) => displayName(u).split(/\s+/)[0] ?? "";

export function Avatar({ user, size = "md" }: { user: User | null; size?: "sm" | "md" }) {
  const letters = displayName(user).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toLocaleUpperCase()).join("") || "?";
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-ember to-[#ff9a52] font-display font-bold text-ink ${size === "sm" ? "h-8 w-8 text-xs" : "h-10 w-10 text-sm"}`}>
      {letters}
    </span>
  );
}

/** Profile card on the home screen; asks to finish onboarding when the profile is still empty. */
export function ProfileCard({ user }: { user: User }) {
  const { t, date } = useI18n();
  if (!user.goal || !user.experienceLevel) {
    return (
      <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3">
          <Avatar user={user} />
          <div>
            <p className="font-display text-lg font-bold">{t("h.completeTitle")}</p>
            <p className="text-sm text-steel">{t("h.completeText")}</p>
          </div>
        </div>
        <Link href="/onboarding" className="btn">{t("h.completeCta")}<ArrowRight className="h-4 w-4" /></Link>
      </section>
    );
  }
  const body = user.age && user.heightCm && user.weightKg ? t("ob.profile", { age: user.age, h: user.heightCm, w: user.weightKg }) : "–";
  const rows: [React.ReactNode, MessageKey, string][] = [
    [<Target key="t" />, "ob.goal", t(`ob.g.${user.goal}` as MessageKey)],
    [<Activity key="a" />, "ob.level", t(`ob.t.${user.experienceLevel}` as MessageKey)],
    [<CalendarDays key="c" />, "ob.days", user.daysPerWeek ? t("ob.daysVal", { n: user.daysPerWeek }) : "–"],
    [<UserIcon key="u" />, "ob.s1", body],
  ];
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <Avatar user={user} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-bold">{displayName(user)}</p>
          <p className="truncate text-sm text-steel">{user.email}</p>
        </div>
        {user.createdAt && <p className="hidden text-xs text-steel sm:block">{t("h.memberSince", { d: date(user.createdAt, { month: "long", year: "numeric" }) })}</p>}
        <Link href="/dashboard/profile" className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-sm font-semibold hover:border-ink/30 hover:bg-bone">
          <Pencil className="h-3.5 w-3.5" aria-hidden />{t("pr.editShort")}
        </Link>
      </div>
      <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
        {rows.map(([icon, label, value]) => (
          <div key={label} className="bg-white px-4 py-3">
            <dt className="flex items-center gap-1.5 text-xs text-steel [&>svg]:h-3.5 [&>svg]:w-3.5">{icon}{t(label)}</dt>
            <dd className="mt-1 text-sm font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 text-xs">
        <span className="flex items-center gap-1.5 text-steel"><Dumbbell className="h-3.5 w-3.5" aria-hidden />{t("ob.gear")}:</span>
        <span className="flex flex-wrap gap-1">
          {(user.availableEquipment ?? []).map((e) => <span key={e} className="rounded-full bg-bone px-2 py-0.5 font-medium">{t(`ob.e.${e}` as MessageKey)}</span>)}
        </span>
        <span className="flex items-center gap-1.5 text-steel"><ShieldCheck className="h-3.5 w-3.5" aria-hidden />{t("ob.avoid")}:</span>
        <span className="font-medium">
          {user.injuryContraindications?.length ? user.injuryContraindications.map((a) => t(`ob.i.${a}` as MessageKey)).join(", ") : t("ob.noInjury")}
        </span>
      </div>
    </section>
  );
}

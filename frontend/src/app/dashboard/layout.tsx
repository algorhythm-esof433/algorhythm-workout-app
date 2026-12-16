"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { BookOpen, CalendarDays, ChartNoAxesCombined, Dumbbell, House, LogOut, UserPen } from "lucide-react";
import { useAuth } from "@/lib/authContext";
import LogoutDialog from "@/components/LogoutDialog";
import { Avatar, displayName } from "@/components/profile";
import { LanguageToggle, useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n/messages";

// "Train" opens the next workout that is not done yet (resolved in workout/[id]/page.tsx).
const nav: [string, MessageKey, typeof House][] = [
  ["/dashboard", "nav.home", House],
  ["/dashboard/calendar", "nav.calendar", CalendarDays],
  ["/dashboard/workout/next", "nav.train", Dumbbell],
  ["/dashboard/library", "nav.library", BookOpen],
  ["/dashboard/analytics", "nav.progress", ChartNoAxesCombined],
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const { t } = useI18n();
  const path = usePathname();
  const r = useRouter();
  useEffect(() => {
    if (!loading && !user && process.env.NEXT_PUBLIC_DEMO !== "1") r.replace("/login");
  }, [loading, user, r]);

  const [askLogout, setAskLogout] = useState(false);
  const closeLogout = useCallback(() => setAskLogout(false), []);
  const isActive = (h: string) => (h === "/dashboard" ? path === h : path.startsWith(h.replace(/\/next$/, "")));

  return (
    <div className="min-h-screen md:flex">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-1 border-r border-line bg-white/60 p-5 md:flex">
        <span className="mb-6 flex items-center gap-2 font-display text-xl font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink text-ember"><Dumbbell className="h-4 w-4" /></span>Algorhythm
        </span>
        {nav.map(([h, k, Icon]) => (
          <Link key={h} href={h} aria-current={isActive(h) ? "page" : undefined}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${isActive(h) ? "bg-ink font-semibold text-bone" : "text-steel hover:bg-bone hover:text-ink"}`}>
            <Icon className="h-4 w-4" aria-hidden />{t(k)}
          </Link>
        ))}
        <span className="my-2 border-t border-line" aria-hidden />
        <Link href="/dashboard/profile" aria-current={isActive("/dashboard/profile") ? "page" : undefined}
          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${isActive("/dashboard/profile") ? "bg-ink font-semibold text-bone" : "text-steel hover:bg-bone hover:text-ink"}`}>
          <UserPen className="h-4 w-4" aria-hidden />{t("pr.edit")}
        </Link>
        <div className="mt-auto space-y-4">
          <LanguageToggle />
          <button type="button" onClick={() => setAskLogout(true)}
            className="flex w-full items-center gap-3 rounded-lg border border-rust/25 bg-rust/5 px-3 py-2.5 text-sm font-semibold text-rust transition hover:border-rust hover:bg-rust hover:text-white">
            <LogOut className="h-4 w-4" aria-hidden />{t("nav.logout")}
          </button>
        </div>
      </aside>
      <div className="flex-1 overflow-x-hidden">
        <header className="flex items-center justify-between border-b border-line bg-white/70 px-4 py-3 md:hidden">
          <span className="flex items-center gap-2 font-display text-lg font-bold">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-ink text-ember"><Dumbbell className="h-3.5 w-3.5" /></span>Algorhythm
          </span>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            {user && (
              <>
                <Link href="/dashboard/profile" aria-label={`${t("pr.title")}: ${displayName(user)}`}><Avatar user={user} size="sm" /></Link>
                <button type="button" onClick={() => setAskLogout(true)} className="grid h-8 w-8 place-items-center rounded-full bg-rust/10 text-rust hover:bg-rust hover:text-white" aria-label={t("nav.logout")}><LogOut className="h-4 w-4" /></button>
              </>
            )}
          </div>
        </header>
        <main className="p-4 pb-28 md:p-8 md:pb-10">{children}</main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-line bg-bone/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {nav.map(([h, k, Icon]) => (
          <Link key={h} href={h} aria-current={isActive(h) ? "page" : undefined}
            className={`flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] ${isActive(h) ? "font-bold text-ink" : "text-steel"}`}>
            <Icon className={`h-5 w-5 ${isActive(h) ? "text-ember" : ""}`} aria-hidden />{t(k)}
          </Link>
        ))}
      </nav>
      {askLogout && <LogoutDialog onCancel={closeLogout} onConfirm={logout} />}
    </div>
  );
}

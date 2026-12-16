// Brand pieces shared by the auth and onboarding screens.
import { Dumbbell } from "lucide-react";

export function Logo({ small = false, dark = false }: { small?: boolean; dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display font-bold ${small ? "text-lg" : "text-xl"} ${dark ? "text-bone" : "text-ink"}`}>
      <span className={`grid place-items-center rounded-lg ${dark ? "bg-ember text-ink" : "bg-ink text-ember"} ${small ? "h-7 w-7" : "h-9 w-9"}`}>
        <Dumbbell className={small ? "h-3.5 w-3.5" : "h-4 w-4"} />
      </span>
      Algorhythm
    </span>
  );
}

/** Glows and grid behind the dark side panels. Put it first inside a `relative overflow-hidden` element. */
export function DarkBackdrop() {
  return (
    <>
      <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-ember/25 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-cobalt/25 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:44px_44px]" aria-hidden />
    </>
  );
}

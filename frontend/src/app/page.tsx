import Link from "next/link";
export default function Landing(){
  return <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
    <p className="font-display text-6xl font-bold leading-[0.95] sm:text-8xl">Last week: 60 kg × 10.<br/>This week: 62.5.</p>
    <p className="mt-8 max-w-prose text-lg text-steel">Algorhythm builds your plan from a verified exercise library, watches how your sets really go, and proposes changes you approve before anything shifts.</p>
    <div className="mt-10 flex gap-3"><Link href="/register" className="btn">Create account</Link><Link href="/login" className="btn-ghost">Log in</Link></div>
  </main>;
}

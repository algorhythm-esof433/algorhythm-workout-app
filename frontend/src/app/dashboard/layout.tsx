"use client";
import Link from "next/link";import {usePathname,useRouter} from "next/navigation";import {useEffect} from "react";
import {useAuth} from "@/lib/authContext";
const nav=[["/dashboard","Home"],["/dashboard/calendar","Calendar"],["/dashboard/library","Library"],["/dashboard/analytics","Progress"]];
export default function Shell({children}:{children:React.ReactNode}){
  const {user,loading,logout}=useAuth();const path=usePathname();const r=useRouter();
  useEffect(()=>{if(!loading&&!user&&!process.env.NEXT_PUBLIC_DEMO)r.replace("/login");},[loading,user,r]);
  const links=(c:string)=>nav.map(([h,l])=><Link key={h} href={h} aria-current={path===h?"page":undefined} className={`${c} ${path===h?"font-bold text-cobalt":"text-steel"}`}>{l}</Link>);
  return <div className="min-h-screen md:flex">
    <aside className="hidden w-56 shrink-0 flex-col gap-4 border-r border-line p-6 md:flex"><span className="font-display text-xl font-bold">Algorhythm</span>{links("py-1")}
      <button onClick={logout} className="mt-auto text-left text-sm text-steel">Log out</button></aside>
    <main className="flex-1 overflow-x-hidden p-4 pb-24 md:p-8 md:pb-8">{children}</main>
    <nav className="fixed inset-x-0 bottom-0 flex justify-around border-t border-line bg-bone py-3 text-sm md:hidden">{links("px-2")}</nav>
  </div>;
}

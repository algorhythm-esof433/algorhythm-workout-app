"use client";
import {useState} from "react";
import AdaptationBanner from "@/components/ai/AdaptationBanner";
export default function Home(){
  const [banner,setBanner]=useState<string|null>("High fatigue across your last 2 Upper Body sessions. Apply a 15% volume deload next week?"); // mock until feedbackEngine is ready
  const [done,setDone]=useState(false);
  return <div className="max-w-2xl space-y-6">
    <h1 className="font-display text-3xl font-bold">Home</h1>
    {banner&&<AdaptationBanner message={banner} onApprove={()=>{setBanner(null);setDone(true);}} onDismiss={()=>setBanner(null)}/>}
    {done&&<p role="status" className="text-sm text-steel">Deload applied to next week.</p>}
    <div className="grid grid-cols-2 gap-3">
      <div className="rounded-md border border-line bg-white p-4"><p className="font-display text-3xl font-bold">3 of 4</p><p className="text-sm text-steel">workouts done this week</p></div>
      <div className="rounded-md border border-line bg-white p-4"><p className="font-display text-3xl font-bold">5 days</p><p className="text-sm text-steel">current streak</p></div>
    </div>
  </div>;
}

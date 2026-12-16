"use client";
import {useState} from "react";import {useRouter} from "next/navigation";
import {api} from "@/lib/apiClient";
import type {Onboarding,Goal,Tier,Equipment} from "@/types";
const goals:[Goal,string][]=[["HYPERTROPHY","Build muscle"],["STRENGTH","Get stronger"],["WEIGHT_LOSS","Lose fat"],["ENDURANCE","Build endurance"],["GENERAL_FITNESS","General fitness"]];
const tiers:[Tier,string][]=[["BEGINNER","Beginner"],["INTERMEDIATE","Intermediate"],["ADVANCED","Advanced"]];
const gear:[Equipment,string][]=[["BODYWEIGHT","Bodyweight"],["DUMBBELL","Dumbbells"],["BARBELL","Barbell"],["CABLE","Cables"],["MACHINE","Machines"]];
export default function Onboard(){
  const r=useRouter();const [step,setStep]=useState(0);const [err,setErr]=useState("");const [busy,setBusy]=useState(false);
  const [d,setD]=useState<Onboarding>({age:25,gender:"",heightCm:175,weightKg:70,goal:"HYPERTROPHY",tier:"BEGINNER",equipment:[],daysPerWeek:3,disclaimerAccepted:false});
  const set=<K extends keyof Onboarding>(k:K,v:Onboarding[K])=>setD(p=>({...p,[k]:v}));
  const num=(k:"age"|"heightCm"|"weightKg",l:string)=><label className="block text-sm font-medium">{l}<input className="field mt-1" type="number" inputMode="decimal" value={d[k]} onChange={e=>set(k,+e.target.value)}/></label>;
  const valid=[d.age>=13&&d.heightCm>=100&&d.weightKg>=30&&!!d.gender,true,d.equipment.length>0,d.disclaimerAccepted][step];
  async function finish(){setBusy(true);setErr("");
    try{await api("/api/users/onboarding",{method:"PUT",body:JSON.stringify({age:d.age,weightKg:d.weightKg,heightCm:d.heightCm,experienceLevel:d.tier,goal:d.goal,availableEquipment:d.equipment,injuryContraindications:[],daysPerWeek:d.daysPerWeek})});await api("/api/plans/generate",{method:"POST"}).catch(()=>{});r.push("/dashboard/calendar");}
    catch(e){setErr((e as Error).message);setBusy(false);}}
  const Pills=<T extends string>(items:[T,string][],sel:(v:T)=>boolean,on:(v:T)=>void)=><div className="flex flex-wrap gap-2">{items.map(([v,l])=><button type="button" key={v} className="pill" aria-pressed={sel(v)} onClick={()=>on(v)}>{l}</button>)}</div>;
  return <main className="mx-auto min-h-screen max-w-md px-6 py-10">
    <div className="mb-8 flex gap-1" aria-label={`Step ${step+1} of 4`}>{[0,1,2,3].map(i=><div key={i} className={`h-1 flex-1 rounded ${i<=step?"bg-cobalt":"bg-line"}`}/>)}</div>
    {step===0&&<section className="space-y-4"><h1 className="font-display text-3xl font-bold">About you</h1>{num("age","Age")}{num("heightCm","Height (cm)")}{num("weightKg","Weight (kg)")}
      <label className="block text-sm font-medium">Gender<select className="field mt-1" value={d.gender} onChange={e=>set("gender",e.target.value)}><option value="">Select</option><option>Female</option><option>Male</option><option>Other</option></select></label></section>}
    {step===1&&<section className="space-y-5"><h1 className="font-display text-3xl font-bold">Your goal</h1>{Pills(goals,v=>d.goal===v,v=>set("goal",v))}
      <h2 className="font-semibold">Experience</h2>{Pills(tiers,v=>d.tier===v,v=>set("tier",v))}</section>}
    {step===2&&<section className="space-y-5"><h1 className="font-display text-3xl font-bold">Your gym</h1><h2 className="font-semibold">Equipment you can use</h2>
      {Pills(gear,v=>d.equipment.includes(v),v=>set("equipment",d.equipment.includes(v)?d.equipment.filter(x=>x!==v):[...d.equipment,v]))}
      <label className="block text-sm font-medium">Days per week: {d.daysPerWeek}<input className="mt-2 w-full" type="range" min={2} max={6} value={d.daysPerWeek} onChange={e=>set("daysPerWeek",+e.target.value)}/></label></section>}
    {step===3&&<section className="space-y-5"><h1 className="font-display text-3xl font-bold">Before we build your plan</h1>
      <p className="text-steel">Plans are general fitness guidance. BMI and similar figures are population screening tools, not diagnoses. If you have an injury or health condition, talk to a doctor first.</p>
      <label className="flex gap-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5" checked={d.disclaimerAccepted} onChange={e=>set("disclaimerAccepted",e.target.checked)}/>I have read and accept this.</label></section>}
    {err&&<p role="alert" className="mt-4 text-sm text-rust">{err}</p>}
    <div className="mt-10 flex gap-3">{step>0&&<button className="btn-ghost" onClick={()=>setStep(step-1)}>Back</button>}
      <button className="btn flex-1" disabled={!valid||busy} onClick={()=>step<3?setStep(step+1):finish()}>{step<3?"Continue":busy?"Saving…":"Generate my plan"}</button></div>
  </main>;
}

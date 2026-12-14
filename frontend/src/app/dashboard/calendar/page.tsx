"use client";
import {useEffect,useState} from "react";
import DragDropCalendar,{weekOf} from "@/components/calendar/DragDropCalendar";
import {api} from "@/lib/apiClient";
import type {Session} from "@/types";
const monday=()=>{const d=new Date();d.setDate(d.getDate()-((d.getDay()+6)%7));return d;};
export default function CalendarPage(){
  const days=weekOf(monday());const [s,setS]=useState<Session[]|null>(null);
  useEffect(()=>{api<Session[]>("/api/plans/calendar").then(setS).catch(()=>setS([ // mock data until backend is ready
    {id:"1",title:"Upper Body A",focus:"upper",date:days[0],status:"scheduled"},
    {id:"2",title:"Lower Body A",focus:"lower",date:days[2],status:"scheduled"},
    {id:"3",title:"Upper Body B",focus:"upper",date:days[4],status:"scheduled"}]));},[]);
  return <div><h1 className="mb-6 font-display text-3xl font-bold">This week</h1>
    {s?<DragDropCalendar initial={s} days={days}/>:<p className="text-steel">Loading your schedule…</p>}</div>;
}

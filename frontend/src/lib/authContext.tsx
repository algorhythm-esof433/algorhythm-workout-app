"use client";
import {createContext,useContext,useEffect,useState,ReactNode} from "react";
import {api} from "./apiClient";
import type {User} from "@/types";
interface Ctx{user:User|null;loading:boolean;login(e:string,p:string):Promise<void>;register(e:string,p:string):Promise<void>;logout():void}
const AuthCtx=createContext<Ctx>(null!);
export const useAuth=()=>useContext(AuthCtx);
export function AuthProvider({children}:{children:ReactNode}){
  const [user,setUser]=useState<User|null>(null);const [loading,setLoading]=useState(true);
  useEffect(()=>{if(!localStorage.getItem("token")){setLoading(false);return;}
    api<User>("/api/auth/me").then(setUser).catch(()=>localStorage.removeItem("token")).finally(()=>setLoading(false));},[]);
  const auth=async(path:string,email:string,password:string)=>{
    const r=await api<{token:string;user:User}>(path,{method:"POST",body:JSON.stringify({email,password})});
    localStorage.setItem("token",r.token);setUser(r.user);};
  return <AuthCtx.Provider value={{user,loading,login:(e,p)=>auth("/api/auth/login",e,p),register:(e,p)=>auth("/api/auth/register",e,p),
    logout:()=>{localStorage.removeItem("token");setUser(null);location.href="/login";}}}>{children}</AuthCtx.Provider>;
}

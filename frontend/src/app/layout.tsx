import "./globals.css";
import {Space_Grotesk,Inter} from "next/font/google";
import {AuthProvider} from "@/lib/authContext";
const display=Space_Grotesk({subsets:["latin"],variable:"--font-display"});
const body=Inter({subsets:["latin"],variable:"--font-body"});
export const metadata={title:"Algorhythm",description:"Workout plans that adapt to how you actually train."};
export default function Root({children}:{children:React.ReactNode}){
  return <html lang="en" className={`${display.variable} ${body.variable}`}><body><AuthProvider>{children}</AuthProvider></body></html>;
}

import type { Config } from "tailwindcss";
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: { bone:"#F2F3EF", ink:"#15181C", steel:"#5B636B", line:"#D9DCD5", cobalt:"#2B4DFF", rust:"#C2410C" },
    fontFamily: { sans:["var(--font-body)","system-ui","sans-serif"], display:["var(--font-display)","system-ui","sans-serif"] },
  } },
} satisfies Config;

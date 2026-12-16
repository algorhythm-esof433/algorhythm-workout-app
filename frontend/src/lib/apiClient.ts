const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5001";
const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

export async function api<T>(path: string, opts: RequestInit = {}): Promise<T> {
  if (DEMO) {
    const user = { id: "demo", email: "demo@algorhythm.app", onboarded: true };
    if (path === "/api/auth/login" || path === "/api/auth/register")
      return { accessToken: "demo", token: "demo", user } as T;
    if (path === "/api/auth/me" || path === "/api/users/me") return { user } as T;
    if (path === "/api/auth/profile" || path === "/api/users/onboarding" || path === "/api/plans/calendar-move")
      return { ok: true } as T;
  }
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  const res = await fetch(BASE + path, {
    ...opts,
    credentials: "include", // HttpOnly refresh cookie from /api/auth/login
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...opts.headers,
    },
  });
  if (!res.ok) {
    const m = await res.json().catch(() => ({}));
    throw new Error(m.error ?? m.message ?? `Request failed (${res.status})`);
  }
  return res.json();
}

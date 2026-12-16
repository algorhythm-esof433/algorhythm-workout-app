const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5001";
const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

// One shared refresh call when several requests get 401 at the same time.
let refreshing: Promise<boolean> | null = null;
async function refresh(): Promise<boolean> {
  try {
    const r = await fetch(BASE + "/api/auth/refresh", { method: "POST", credentials: "include" });
    if (!r.ok) return false;
    const d = await r.json();
    localStorage.setItem("token", d.accessToken);
    return true;
  } catch {
    return false;
  }
}

export async function api<T>(path: string, opts: RequestInit = {}, retry = true): Promise<T> {
  if (DEMO) {
    const user = {
      id: "demo", email: "demo@algorhythm.app", fullName: "Demo User", experienceLevel: "BEGINNER", goal: "HYPERTROPHY",
      age: 24, heightCm: 178, weightKg: 74, availableEquipment: ["DUMBBELL", "BARBELL", "CABLE", "MACHINE"], injuryContraindications: [], daysPerWeek: 3,
    };
    if (path === "/api/auth/login" || path === "/api/auth/register") return { accessToken: "demo", user } as T;
    if (path === "/api/users/me" && opts.method === "PATCH") return { user: { ...user, ...JSON.parse(String(opts.body ?? "{}")) } } as T;
    if (path === "/api/users/me") return { user, activePlan: null } as T;
    if (path === "/api/users/me/password") return { ok: true } as T;
    if (path === "/api/ai/check") {
      const proposals = sessionStorage.getItem("algorhythm.demoProposal") ? [] : [{
        id: "demo-p1", code: "HIGH_FATIGUE", action: "DELOAD", params: { pct: 15, sessions: 2, windowDays: 7 },
        evidence: { avgRpe: [9.5, 9.7] }, trigger: "2 consecutive sessions with average RPE >= 9.5", createdAt: new Date().toISOString(),
      }];
      return { proposals } as T;
    }
    if (/^\/api\/ai\/proposals\/.+\/(approve|dismiss)$/.test(path)) {
      sessionStorage.setItem("algorhythm.demoProposal", "done");
      return (path.endsWith("approve") ? { applied: "DELOAD", sessionsUpdated: 2 } : { dismissed: true }) as T;
    }
    if (path === "/api/users/onboarding" || path === "/api/plans/generate" || path === "/api/auth/logout" || /^\/api\/sessions\/.+\/reschedule$/.test(path))
      return { ok: true } as T;
  }
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      ...opts,
      credentials: "include", // HttpOnly refresh cookie from /api/auth/login
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...opts.headers },
    });
  } catch {
    throw new ApiError("Can't reach the server. Is the backend running?", 0, "NETWORK");
  }
  const noRefresh = ["/api/auth/login", "/api/auth/register", "/api/auth/refresh"];
  if (res.status === 401 && retry && !noRefresh.includes(path)) {
    if (!refreshing) refreshing = refresh().finally(() => { refreshing = null; });
    if (await refreshing) return api<T>(path, opts, false);
    localStorage.removeItem("token");
  }
  if (!res.ok) {
    const m = await res.json().catch(() => ({}));
    throw new ApiError(m.error ?? m.message ?? `Request failed (${res.status})`, res.status, m.code, m.fields);
  }
  return res.json();
}

/** Error from the backend: `code` and per-field `fields` codes (e.g. EMAIL_TAKEN) let forms show a translated message. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly fields?: Record<string, string>) {
    super(message);
    this.name = "ApiError";
  }
}

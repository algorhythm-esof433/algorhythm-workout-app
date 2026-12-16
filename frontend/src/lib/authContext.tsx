"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./apiClient";
import type { User } from "@/types";

interface Ctx {
  user: User | null;
  loading: boolean;
  login(e: string, p: string): Promise<void>;
  register(e: string, p: string): Promise<void>;
  logout(): void;
}
type AuthResponse = { accessToken?: string; token?: string; user: User };

const AuthCtx = createContext<Ctx>(null!);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!localStorage.getItem("token")) { queueMicrotask(() => setLoading(false)); return; }
    // backend: GET /api/users/me -> { user, activePlan }
    api<{ user: User }>("/api/users/me")
      .then((r) => setUser(r.user))
      .catch(() => localStorage.removeItem("token"))
      .finally(() => setLoading(false));
  }, []);

  const auth = async (path: string, email: string, password: string) => {
    // backend register also needs fullName; use the e-mail name until the form asks for it
    const body = path.endsWith("register") ? { email, password, fullName: email.split("@")[0] } : { email, password };
    const r = await api<AuthResponse>(path, { method: "POST", body: JSON.stringify(body) });
    localStorage.setItem("token", r.accessToken ?? r.token ?? "");
    setUser(r.user);
  };

  return (
    <AuthCtx.Provider
      value={{
        user, loading,
        login: (e, p) => auth("/api/auth/login", e, p),
        register: (e, p) => auth("/api/auth/register", e, p),
        logout: () => { localStorage.removeItem("token"); setUser(null); location.href = "/login"; },
      }}
    >
      {children}
    </AuthCtx.Provider>
  );
}

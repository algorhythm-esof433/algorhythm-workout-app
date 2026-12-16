
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";

import { api } from "./apiClient";
import type { User } from "@/types";

interface Ctx {
  user: User | null;
  loading: boolean;
  login(e: string, p: string): Promise<void>;
  register(e: string, p: string, name: string): Promise<void>;
  logout(): void;
  /** Reload the profile from GET /api/users/me, e.g. after onboarding. */
  refresh(): Promise<void>;
  /** Put a profile the server just returned (e.g. PATCH /api/users/me) into the context. */
  setProfile(u: User): void;
}

const AuthCtx = createContext<Ctx>(null!);

export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // demo mode has no log-in: the api stub returns a sample user
    if (!localStorage.getItem("token") && process.env.NEXT_PUBLIC_DEMO !== "1") {
      queueMicrotask(() => setLoading(false)); // not synchronously inside the effect (react-hooks/set-state-in-effect)
      return;
    }

    api<{ user: User }>("/api/users/me")
      .then((data) => setUser(data.user))
      .catch(() => localStorage.removeItem("token"))
      .finally(() => setLoading(false));
  }, []);

  const auth = async (
    path: string,
    email: string,
    password: string,
    fullName?: string
  ) => {
    const body = fullName
      ? { email, password, fullName }
      : { email, password };

    const result = await api<{
      accessToken: string;
      user: User;
    }>(path, {
      method: "POST",
      body: JSON.stringify(body),
    });

    localStorage.setItem("token", result.accessToken);
    setUser(result.user);
    // the log-in answer has only id, email and name: fetch the full profile for the screens
    await refresh().catch(() => {});
  };

  const refresh = async () => {
    const data = await api<{ user: User }>("/api/users/me");
    setUser(data.user);
  };

  return (
    <AuthCtx.Provider
      value={{
        user,
        loading,
        login: (email, password) =>
          auth("/api/auth/login", email, password),

        register: (email, password, fullName) =>
          auth("/api/auth/register", email, password, fullName),

        refresh,
        setProfile: setUser,

        logout: () => {
          localStorage.removeItem("token");
          setUser(null);
          location.href = "/login";
        },
      }}
    >
      {children}
    </AuthCtx.Provider>
  );
}

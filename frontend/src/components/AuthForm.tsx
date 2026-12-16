
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/authContext";

export default function AuthForm({
  mode,
}: {
  mode: "login" | "register";
}) {
  const { login, register } = useAuth();
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [ok, setOk] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const reg = mode === "register";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");

    if (reg && name.trim().length < 2) {
      return setErr("Please enter your full name.");
    }

    if (reg && pw.length < 8) {
      return setErr("Use a password with at least 8 characters.");
    }

    setBusy(true);

    try {
      if (reg) {
        await register(email, pw, name.trim());
        router.push("/onboarding");
      } else {
        await login(email, pw);
        router.push("/dashboard/calendar");
      }
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6">
      <h1 className="font-display text-4xl font-bold">
        {reg ? "Create your account" : "Welcome back"}
      </h1>

      <form onSubmit={submit} className="mt-8 space-y-4">
        {reg && (
          <input
            className="field"
            type="text"
            required
            minLength={2}
            maxLength={100}
            placeholder="Full name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}

        <input
          className="field"
          type="email"
          required
          placeholder="Email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <input
          className="field"
          type="password"
          required
          placeholder="Password"
          minLength={reg ? 8 : 1}
          maxLength={72}
          autoComplete={reg ? "new-password" : "current-password"}
          value={pw}
          onChange={(e) => setPw(e.target.value)}
        />

        {reg && (
          <label className="flex gap-3 text-sm text-steel">
            <input
              type="checkbox"
              required
              checked={ok}
              onChange={(e) => setOk(e.target.checked)}
              className="mt-1 h-5 w-5"
            />
            <span>
              I understand Algorhythm gives general fitness guidance, not
              medical advice, and I will check with a doctor before starting
              if I have a health condition.
            </span>
          </label>
        )}

        {err && (
          <p role="alert" className="text-sm text-rust">
            {err}
          </p>
        )}

        <button className="btn w-full" disabled={busy}>
          {busy
            ? "Please wait..."
            : reg
              ? "Create account"
              : "Log in"}
        </button>
      </form>

      <p className="mt-6 text-sm text-steel">
        {reg ? "Already registered? " : "New here? "}
        <Link
          className="font-semibold text-cobalt"
          href={reg ? "/login" : "/register"}
        >
          {reg ? "Log in" : "Create an account"}
        </Link>
      </p>
    </main>
  );
}

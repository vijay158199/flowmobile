"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/stores/session";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const login = useSession((s) => s.login);
  const register = useSession((s) => s.register);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") await login(email, password);
      else await register(email, password, String(form.get("name") ?? ""));
      router.replace("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const isLogin = mode === "login";
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-5 py-10">
      <header className="flex flex-col gap-2">
        <div
          aria-hidden
          className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-xl font-bold text-primary-contrast"
        >
          F
        </div>
        <h1 className="text-2xl font-bold">{isLogin ? "Sign in to FlowMobile" : "Create your account"}</h1>
        <p className="text-sm text-muted">
          {isLogin ? "Build and run automations from your phone." : "Your workflows run on the server, not your phone."}
        </p>
      </header>

      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate={false}>
        {!isLogin && (
          <TextField label="Your name" name="name" autoComplete="name" required maxLength={120} />
        )}
        <TextField
          label="Email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          required
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete={isLogin ? "current-password" : "new-password"}
          required
          minLength={isLogin ? 1 : 10}
          hint={isLogin ? undefined : "At least 10 characters, mixing letters with numbers or symbols."}
        />
        {error && (
          <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" loading={busy}>
          {isLogin ? "Sign in" : "Create account"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted">
        {isLogin ? "New here? " : "Already have an account? "}
        <Link href={isLogin ? "/register" : "/login"} className="font-semibold text-primary">
          {isLogin ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </main>
  );
}

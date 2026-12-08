"use client";

import { useState } from "react";
import { createAuthClient } from "better-auth/react";
import { Button } from "@/components/ui";

const client = createAuthClient();

export function LoginForm({ next }: { next?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    const { error } = await client.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    if (error) {
      setPending(false);
      setError(error.status === 429 ? "Too many attempts. Wait a minute and try again." : "That email and password don't match an account. Check both, or ask your administrator.");
      return;
    }
    const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
    window.location.assign(target);
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 grid gap-5" noValidate>
      <label className="grid gap-2">
        <span className="label">Work email</span>
        <input name="email" type="email" autoComplete="username" required className="field" placeholder="name@company.test" />
      </label>
      <label className="grid gap-2">
        <span className="label">Password</span>
        <input name="password" type="password" autoComplete="current-password" required className="field" />
      </label>
      {error && (
        <p role="alert" className="rounded-[4px] border border-red bg-red-soft px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}
      <Button variant="primary" size="lg" arrow type="submit" disabled={pending} className="mt-2 w-full">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

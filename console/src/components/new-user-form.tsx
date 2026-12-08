"use client";

import { useActionState } from "react";
import { createUserAction, type UserState } from "@/app/actions";
import { Button } from "@/components/ui";

export function NewUserForm({ roles }: { roles: { value: string; label: string }[] }) {
  const [state, action, pending] = useActionState<UserState, FormData>(createUserAction, {});
  return (
    <form action={action} className="grid gap-4">
      <label className="grid gap-1.5">
        <span className="label text-[0.64rem]">Full name</span>
        <input name="name" required className="field" />
      </label>
      <label className="grid gap-1.5">
        <span className="label text-[0.64rem]">Work email</span>
        <input name="email" type="email" required className="field" />
      </label>
      <label className="grid gap-1.5">
        <span className="label text-[0.64rem]">Role</span>
        <select name="role" className="field" defaultValue="risk_staff">
          {roles.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5">
        <span className="label text-[0.64rem]">Temporary password</span>
        <input name="password" type="password" required minLength={10} autoComplete="new-password" className="field" />
        <span className="text-[0.75rem] text-ink-2">At least 10 characters. Share it with the person directly.</span>
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red">
          {state.error}
        </p>
      )}
      {state.ok && <p className="text-sm font-medium text-green">Account created.</p>}
      <Button type="submit" variant="primary" arrow disabled={pending}>
        {pending ? "Creating…" : "Create account"}
      </Button>
    </form>
  );
}

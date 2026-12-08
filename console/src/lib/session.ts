import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, type Role } from "@/lib/auth";
import { can, type Permission } from "@/lib/permissions";

export type SessionUser = { id: string; name: string; email: string; role: Role; title: string };

export async function getUser(): Promise<SessionUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = session.user as typeof session.user & { role?: string; title?: string };
  return { id: u.id, name: u.name, email: u.email, role: (u.role ?? "risk_staff") as Role, title: u.title ?? "" };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export async function requirePermission(p: Permission): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user.role, p)) redirect("/?denied=" + p);
  return user;
}

export async function assertPermission(p: Permission): Promise<SessionUser> {
  const user = await getUser();
  if (!user || !can(user.role, p)) throw new Error("You do not have permission to do this.");
  return user;
}

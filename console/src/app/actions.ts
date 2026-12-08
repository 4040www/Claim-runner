"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { db, sqlite } from "@/db";
import { approvals, auditLog, claimEvents, claims, messages, monthlyCosts, systemState } from "@/db/schema";
import { auth, ROLES, type Role } from "@/lib/auth";
import { assertPermission } from "@/lib/session";
import { twd } from "@/lib/format";

const nowStamp = () => new Date().toISOString().slice(0, 19);

function audit(actor: string, action: string, detail: string, severity: "info" | "warn" | "block" = "info", claimId: string | null = null) {
  db.insert(auditLog).values({ at: nowStamp(), actor, actorType: "user", action, detail, severity, claimId }).run();
}

export async function signOutAction() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}

export async function setFrozen(frozen: boolean) {
  const user = await assertPermission("killswitch");
  const set = (key: string, value: string) =>
    db.insert(systemState).values({ key, value }).onConflictDoUpdate({ target: systemState.key, set: { value } }).run();
  set("frozen", String(frozen));
  set("frozen_by", frozen ? user.name : "");
  set("frozen_at", frozen ? nowStamp() : "");
  audit(
    user.name,
    frozen ? "Kill switch: freeze ClaimRunner" : "Kill switch released",
    frozen ? "Card token revoked and negotiation relay stopped for both agents." : "Card token reissued; both agents resumed.",
    frozen ? "block" : "warn",
  );
  revalidatePath("/", "layout");
}

export async function toggleTrack(claimId: string, track: boolean) {
  const user = await assertPermission("claims:track");
  db.update(claims).set({ tracked: track, ...(track ? {} : { takeover: false }) }).where(eq(claims.id, claimId)).run();
  audit(user.name, track ? "Started tracking" : "Stopped tracking", `${claimId} ${track ? "added to" : "removed from"} the Risk Manager Desk.`, "info", claimId);
  revalidatePath("/", "layout");
}

export async function setTakeover(claimId: string, takeover: boolean) {
  const user = await assertPermission("desk:takeover");
  db.update(claims).set({ takeover, tracked: true }).where(eq(claims.id, claimId)).run();
  const last = sqlite.prepare("select coalesce(max(round),0) r from negotiation_messages where claim_id = ?").get(claimId) as { r: number };
  db.insert(messages).values({
    claimId,
    round: last.r,
    speaker: "relay",
    text: takeover ? `${user.name} took over the negotiation. Settlement Agent paused on this claim.` : `${user.name} handed the negotiation back to the Settlement Agent.`,
    offer: null,
    at: nowStamp(),
    author: "Relay",
  }).run();
  audit(user.name, takeover ? "Took over negotiation" : "Handed back to agent", `${claimId}: ${takeover ? "Settlement Agent paused" : "Settlement Agent resumed"}.`, "warn", claimId);
  revalidatePath("/", "layout");
}

export async function postDeskMessage(formData: FormData) {
  const claimId = String(formData.get("claimId") ?? "");
  const kind = String(formData.get("kind") ?? "note");
  const text = String(formData.get("text") ?? "").trim();
  if (!claimId || !text) return;
  const user = await assertPermission(kind === "message" ? "desk:takeover" : "claims:note");
  const claim = db.select().from(claims).where(eq(claims.id, claimId)).get();
  if (!claim) throw new Error("Claim not found.");
  if (kind === "message" && !claim.takeover) throw new Error("Take over the negotiation before writing to the insurer.");
  if (/\$/.test(text)) throw new Error('Write money as "TWD 20,000", never with a dollar sign.');
  const last = sqlite.prepare("select coalesce(max(round),0) r from negotiation_messages where claim_id = ?").get(claimId) as { r: number };
  const offer = /TWD ([\d,]+)/.exec(text);
  db.insert(messages).values({
    claimId,
    round: kind === "message" ? last.r + 1 : last.r,
    speaker: kind === "message" ? "rm" : "rm_note",
    text: kind === "message" ? `TO INSURER: ${text}` : text,
    offer: kind === "message" && offer ? Number(offer[1].replace(/,/g, "")) : null,
    at: nowStamp(),
    author: user.name,
  }).run();
  audit(user.name, kind === "message" ? "Message to insurer (risk manager)" : "Added note", `${claimId}: ${text.slice(0, 120)}`, "info", claimId);
  revalidatePath("/desk");
  revalidatePath(`/claims/${claimId}`);
}

export type DecideState = { ok?: boolean; error?: string };

export async function decideApproval(_prev: DecideState, formData: FormData): Promise<DecideState> {
  try {
    const user = await assertPermission("approvals:decide");
    const id = Number(formData.get("id"));
    const decision = String(formData.get("decision"));
    const signature = String(formData.get("signature") ?? "").trim().replace(/\s+/g, " ");
    const a = db.select().from(approvals).where(eq(approvals.id, id)).get();
    if (!a || a.status !== "pending") return { error: "This request has already been decided." };
    const expected = `${a.claimId ?? "PAYMENT"} ${twd(a.amount)} approve`;
    if (decision === "approve" && signature.toLowerCase() !== expected.toLowerCase()) {
      return { error: `Type exactly: ${expected}` };
    }
    const decidedAt = nowStamp();
    db.update(approvals)
      .set({ status: decision === "approve" ? "approved" : "rejected", decidedAt, decidedBy: user.name, signature: decision === "approve" ? expected : null })
      .where(eq(approvals.id, id))
      .run();
    if (a.claimId) {
      db.insert(claimEvents).values({
        claimId: a.claimId,
        at: decidedAt,
        actor: user.name,
        kind: "approval",
        text: decision === "approve" ? `${a.title}: signed "${expected}".` : `${a.title}: rejected by ${user.name}.`,
      }).run();
      if (decision === "approve" && a.kind === "settlement") {
        db.update(claims).set({ stage: "settled", settledAmount: a.amount, settledDate: decidedAt.slice(0, 10), nextAction: "Waiting for payout to land" }).where(eq(claims.id, a.claimId)).run();
      }
      if (decision === "approve" && a.kind === "filing") {
        db.update(claims).set({ status: "in_progress", stage: "filed", filedDate: decidedAt.slice(0, 10), nextAction: "Waiting for insurer's first response" }).where(eq(claims.id, a.claimId)).run();
      }
      if (decision === "reject" && a.kind === "settlement") {
        db.update(claims).set({ stage: "negotiating", nextAction: "Risk manager rejected the proposal; agent re-counters inside the brief" }).where(eq(claims.id, a.claimId)).run();
      }
    }
    audit(user.name, decision === "approve" ? "Approved" : "Rejected", `${a.title} (${twd(a.amount)}).`, decision === "approve" ? "info" : "warn", a.claimId);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong." };
  }
}

export type CostState = { ok?: boolean; error?: string };

export async function saveCost(_prev: CostState, formData: FormData): Promise<CostState> {
  try {
    const user = await assertPermission("costs:edit");
    const month = String(formData.get("month") ?? "");
    if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Pick a month." };
    const n = (k: string) => {
      const v = Number(String(formData.get(k) ?? "0").replace(/,/g, ""));
      if (!Number.isFinite(v) || v < 0) throw new Error(`${k} must be a positive number.`);
      return v;
    };
    const row = {
      month,
      claimsWorked: Math.round(n("claimsWorked")),
      haikuInput: Math.round(n("haikuInput")),
      haikuOutput: Math.round(n("haikuOutput")),
      sonnetInput: Math.round(n("sonnetInput")),
      sonnetOutput: Math.round(n("sonnetOutput")),
      modelCost: 0,
      staffHours: n("staffHours"),
      staffCost: 0,
      toolsCost: Math.round(n("toolsCost")),
      paymentFees: Math.round(n("paymentFees")),
      surveyFees: Math.round(n("surveyFees")),
      notes: String(formData.get("notes") ?? "").trim() || null,
      updatedBy: user.name,
      updatedAt: nowStamp(),
    };
    // Cell 8 Step 5: list prices (USD per 1M tokens) × 3 for retries and Check passes, TWD 32 per USD.
    const usd = (row.haikuInput * 0.1 + row.haikuOutput * 0.5 + row.sonnetInput * 2 + row.sonnetOutput * 10) / 1e6;
    row.modelCost = Math.round(usd * 3 * 32);
    row.staffCost = Math.round(row.staffHours * 600);
    db.insert(monthlyCosts).values(row).onConflictDoUpdate({ target: monthlyCosts.month, set: row }).run();
    audit(user.name, "Cost month saved", `${month}: total ${twd(row.modelCost + row.staffCost + row.toolsCost + row.paymentFees + row.surveyFees)}.`);
    revalidatePath("/costs");
    revalidatePath("/analytics");
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong." };
  }
}

export type UserState = { ok?: boolean; error?: string };

export async function createUserAction(_prev: UserState, formData: FormData): Promise<UserState> {
  try {
    const admin = await assertPermission("users:manage");
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const role = String(formData.get("role")) as Role;
    const password = String(formData.get("password") ?? "");
    if (!name || !/^[^@\s]+@[^@\s]+$/.test(email)) return { error: "Enter a name and a valid email." };
    if (!ROLES.includes(role)) return { error: "Pick a role." };
    if (password.length < 10) return { error: "The temporary password needs at least 10 characters." };
    const exists = sqlite.prepare("select 1 from user where email = ?").get(email);
    if (exists) return { error: "Someone already uses that email." };
    const ctx = await auth.$context;
    const user = await ctx.internalAdapter.createUser({ name, email, emailVerified: true }, { method: "admin" });
    await ctx.internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: user.id, password: await ctx.password.hash(password) });
    sqlite.prepare("update user set role = ? where id = ?").run(role, user.id);
    audit(admin.name, "User created", `${email} as ${role}.`);
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong." };
  }
}

export async function setUserRole(formData: FormData) {
  const admin = await assertPermission("users:manage");
  const id = String(formData.get("id"));
  const role = String(formData.get("role")) as Role;
  if (!ROLES.includes(role)) throw new Error("Unknown role.");
  if (id === admin.id && role !== "admin") throw new Error("You cannot remove your own admin role.");
  sqlite.prepare("update user set role = ? where id = ?").run(role, id);
  audit(admin.name, "Role changed", `User ${id} is now ${role}.`, "warn");
  revalidatePath("/admin/users");
}

export async function revokeSessions(formData: FormData) {
  const admin = await assertPermission("users:manage");
  const id = String(formData.get("id"));
  sqlite.prepare('delete from session where "userId" = ?').run(id);
  audit(admin.name, "Sessions revoked", `All sessions for user ${id} signed out.`, "warn");
  revalidatePath("/admin/users");
}

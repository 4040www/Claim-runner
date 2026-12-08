import "server-only";
import { and, asc, desc, eq, inArray, like, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  approvals,
  auditLog,
  autonomyEvents,
  claimDocuments,
  claimEvents,
  claims,
  insurers,
  invoices,
  messages,
  monthlyCosts,
  policies,
  systemState,
  type Claim,
} from "@/db/schema";

export async function getSystemState() {
  const rows = db.select().from(systemState).all();
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    frozen: map.frozen === "true",
    frozenBy: map.frozen_by ?? null,
    frozenAt: map.frozen_at ?? null,
    lastScan: map.last_scan ?? null,
  };
}

export function pendingApprovalCount() {
  return db.select({ n: sql<number>`count(*)` }).from(approvals).where(eq(approvals.status, "pending")).get()?.n ?? 0;
}

export function insurerMap() {
  return Object.fromEntries(db.select().from(insurers).all().map((i) => [i.id, i]));
}

export type ClaimListItem = Claim & {
  insurerName: string;
  insurerColor: string;
  missingDocs: string[];
  messageCount: number;
  pendingApproval: string | null;
};

export type ClaimFilters = {
  status?: string;
  q?: string;
  year?: string;
  insurer?: string;
  cr?: string;
  outcome?: string;
  tier?: string;
  type?: string;
  quarter?: string;
  stage?: string;
};

export function listClaims(f: ClaimFilters): ClaimListItem[] {
  return decorate(listClaimRows(f));
}

function listClaimRows(f: ClaimFilters): Claim[] {
  const where = [];
  if (f.status && f.status !== "all") where.push(eq(claims.status, f.status as Claim["status"]));
  if (f.year) where.push(like(claims.lossDate, `${f.year}-%`));
  if (f.insurer) where.push(eq(claims.insurerId, f.insurer));
  if (f.cr === "yes") where.push(eq(claims.usedClaimRunner, true));
  if (f.cr === "no") where.push(eq(claims.usedClaimRunner, false));
  if (f.outcome) where.push(eq(claims.outcome, f.outcome as NonNullable<Claim["outcome"]>));
  if (f.tier) where.push(eq(claims.tier, Number(f.tier)));
  if (f.type) where.push(eq(claims.lossType, f.type));
  if (f.stage) where.push(eq(claims.stage, f.stage as Claim["stage"]));
  if (f.year && f.quarter) {
    const q = Number(f.quarter);
    const from = `${f.year}-${String(q * 3 - 2).padStart(2, "0")}`;
    const to = `${f.year}-${String(q * 3).padStart(2, "0")}-99`;
    where.push(sql`${claims.lossDate} >= ${from} and ${claims.lossDate} <= ${to}`);
  }
  if (f.q) {
    const q = `%${f.q}%`;
    where.push(or(like(claims.id, q), like(claims.shipmentId, q), like(claims.customer, q), like(claims.goods, q), like(claims.route, q)));
  }
  const rows = db
    .select()
    .from(claims)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(claims.lossDate), desc(claims.id))
    .all();
  return rows;
}

/** Every claim not yet completed, for the pipeline board. */
export function openClaims(): ClaimListItem[] {
  return decorate(db.select().from(claims).where(sql`${claims.status} != 'completed'`).orderBy(asc(claims.lossDate)).all());
}

function decorate(rows: Claim[]): ClaimListItem[] {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const ins = insurerMap();
  const docs = db
    .select({ claimId: claimDocuments.claimId, name: claimDocuments.name })
    .from(claimDocuments)
    .where(and(inArray(claimDocuments.claimId, ids), sql`${claimDocuments.status} != 'received'`))
    .all();
  const missing: Record<string, string[]> = {};
  for (const d of docs) (missing[d.claimId] ??= []).push(d.name);
  const counts = db
    .select({ claimId: messages.claimId, n: sql<number>`count(*)` })
    .from(messages)
    .where(inArray(messages.claimId, ids))
    .groupBy(messages.claimId)
    .all();
  const countMap = Object.fromEntries(counts.map((c) => [c.claimId, c.n]));
  const pend = db
    .select({ claimId: approvals.claimId, title: approvals.title })
    .from(approvals)
    .where(and(inArray(approvals.claimId, ids), eq(approvals.status, "pending")))
    .all();
  const pendMap = Object.fromEntries(pend.map((p) => [p.claimId, p.title]));
  return rows.map((r) => ({
    ...r,
    insurerName: ins[r.insurerId]?.name ?? r.insurerId,
    insurerColor: ins[r.insurerId]?.color ?? "var(--ink-3)",
    missingDocs: missing[r.id] ?? [],
    messageCount: countMap[r.id] ?? 0,
    pendingApproval: pendMap[r.id] ?? null,
  }));
}

export function claimCounts(f: ClaimFilters = {}) {
  const rows = listClaimRows({ ...f, status: undefined }).reduce<{ status: Claim["status"]; n: number }[]>((acc, c) => {
    const r = acc.find((x) => x.status === c.status);
    if (r) r.n++;
    else acc.push({ status: c.status, n: 1 });
    return acc;
  }, []);
  const out = { pending: 0, in_progress: 0, completed: 0, all: 0 };
  for (const r of rows) {
    out[r.status] = r.n;
    out.all += r.n;
  }
  return out;
}

export function getClaim(id: string) {
  const claim = db.select().from(claims).where(eq(claims.id, id)).get();
  if (!claim) return null;
  const policy = db.select().from(policies).where(eq(policies.id, claim.policyId)).get()!;
  const insurer = db.select().from(insurers).where(eq(insurers.id, claim.insurerId)).get()!;
  return {
    claim,
    policy: { ...policy, requiredDocuments: JSON.parse(policy.requiredDocuments) as string[], originalsRequired: JSON.parse(policy.originalsRequired) as string[] },
    insurer,
    documents: db.select().from(claimDocuments).where(eq(claimDocuments.claimId, id)).all(),
    events: db.select().from(claimEvents).where(eq(claimEvents.claimId, id)).orderBy(asc(claimEvents.at)).all(),
    messages: db.select().from(messages).where(eq(messages.claimId, id)).orderBy(asc(messages.id)).all(),
    approvals: db.select().from(approvals).where(eq(approvals.claimId, id)).orderBy(desc(approvals.requestedAt)).all(),
    otherPolicies: db.select().from(policies).where(and(eq(policies.lossType, claim.lossType), sql`${policies.id} != ${claim.policyId}`)).all(),
  };
}

export function trackedClaims() {
  const rows = db.select().from(claims).where(eq(claims.tracked, true)).orderBy(desc(claims.takeover), asc(claims.status), desc(claims.lossDate)).all();
  return decorate(rows);
}

export function messagesFor(ids: string[]) {
  if (!ids.length) return [];
  return db.select().from(messages).where(inArray(messages.claimId, ids)).orderBy(asc(messages.id)).all();
}

export function listApprovals(status: "pending" | "decided") {
  const where = status === "pending" ? eq(approvals.status, "pending") : sql`${approvals.status} != 'pending'`;
  return db
    .select()
    .from(approvals)
    .where(where)
    .orderBy(status === "pending" ? asc(approvals.requestedAt) : desc(approvals.decidedAt))
    .limit(status === "pending" ? 500 : 120)
    .all();
}

export function allClaims() {
  return db.select().from(claims).all();
}
export function allCosts() {
  return db.select().from(monthlyCosts).orderBy(asc(monthlyCosts.month)).all();
}
export function allInvoices() {
  return db.select().from(invoices).orderBy(asc(invoices.month)).all();
}
export function allPolicies() {
  return db.select().from(policies).all().map((p) => ({ ...p, requiredDocuments: JSON.parse(p.requiredDocuments) as string[], originalsRequired: JSON.parse(p.originalsRequired) as string[] }));
}
export function allInsurers() {
  return db.select().from(insurers).all();
}

export function auditEntries(f: { q?: string; type?: string; severity?: string; page?: number }) {
  const where = [];
  if (f.type) where.push(eq(auditLog.actorType, f.type as "agent"));
  if (f.severity) where.push(eq(auditLog.severity, f.severity as "info"));
  if (f.q) {
    const q = `%${f.q}%`;
    where.push(or(like(auditLog.action, q), like(auditLog.detail, q), like(auditLog.claimId, q), like(auditLog.actor, q)));
  }
  const cond = where.length ? and(...where) : undefined;
  const total = db.select({ n: sql<number>`count(*)` }).from(auditLog).where(cond).get()?.n ?? 0;
  const page = Math.max(1, f.page ?? 1);
  const rows = db.select().from(auditLog).where(cond).orderBy(desc(auditLog.at), desc(auditLog.id)).limit(50).offset((page - 1) * 50).all();
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / 50)) };
}

export function guardrailCounts() {
  return db
    .select({ action: auditLog.action, severity: auditLog.severity, n: sql<number>`count(*)` })
    .from(auditLog)
    .where(sql`${auditLog.actorType} in ('check','system')`)
    .groupBy(auditLog.action, auditLog.severity)
    .all();
}

export function autonomy() {
  return db.select().from(autonomyEvents).orderBy(asc(autonomyEvents.at)).all();
}

export function recentActivity(limit = 8) {
  return db.select().from(auditLog).where(sql`${auditLog.action} != 'Nightly scan'`).orderBy(desc(auditLog.at), desc(auditLog.id)).limit(limit).all();
}
export function recentScans(limit = 14) {
  return db.select().from(auditLog).where(eq(auditLog.action, "Nightly scan")).orderBy(desc(auditLog.at)).limit(limit).all();
}

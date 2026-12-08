import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export const insurers = sqliteTable("insurers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color").notNull(),
});

export const policies = sqliteTable("policies", {
  id: text("id").primaryKey(),
  insurerId: text("insurer_id").notNull(),
  cover: text("cover").notNull(),
  lossType: text("loss_type").notNull(), // cargo | fleet | warehouse
  limitTwd: integer("limit_twd").notNull(),
  deductibleTwd: integer("deductible_twd").notNull(),
  notifyWithinDays: integer("notify_within_days").notNull(),
  fileWithinDays: integer("file_within_days").notNull(),
  requiredDocuments: text("required_documents").notNull(), // JSON string[]
  originalsRequired: text("originals_required").notNull(), // JSON string[]
});

export type ClaimStatus = "pending" | "in_progress" | "completed";
export type ClaimStage =
  | "detected"
  | "documents"
  | "awaiting_filing"
  | "filed"
  | "negotiating"
  | "awaiting_signature"
  | "settled"
  | "paid"
  | "closed";
export type ClaimOutcome = "paid_full" | "paid_short" | "no_deal" | "denied" | "withdrawn";

export const claims = sqliteTable("claims", {
  id: text("id").primaryKey(),
  shipmentId: text("shipment_id").notNull(),
  route: text("route").notNull(),
  customer: text("customer").notNull(),
  goods: text("goods").notNull(),
  lossType: text("loss_type").notNull(),
  complaintRef: text("complaint_ref"),
  lossDate: text("loss_date").notNull(),
  detectedDate: text("detected_date").notNull(),
  filedDate: text("filed_date"),
  settledDate: text("settled_date"),
  paidDate: text("paid_date"),
  insurerId: text("insurer_id").notNull(),
  policyId: text("policy_id").notNull(),
  declaredValue: integer("declared_value").notNull(),
  lossAmount: integer("loss_amount").notNull(),
  deductible: integer("deductible").notNull(),
  netClaimable: integer("net_claimable").notNull(),
  walkAway: integer("walk_away"),
  settledAmount: integer("settled_amount"),
  paidAmount: integer("paid_amount"),
  payoutRatio: real("payout_ratio"),
  status: text("status").$type<ClaimStatus>().notNull(),
  stage: text("stage").$type<ClaimStage>().notNull(),
  outcome: text("outcome").$type<ClaimOutcome>(),
  usedClaimRunner: integer("used_claimrunner", { mode: "boolean" }).notNull(),
  tier: integer("tier").notNull(),
  handbackReason: text("handback_reason"),
  shortfallReason: text("shortfall_reason"),
  daysToSettle: integer("days_to_settle"),
  surveyFee: integer("survey_fee").notNull().default(0),
  tracked: integer("tracked", { mode: "boolean" }).notNull().default(false),
  takeover: integer("takeover", { mode: "boolean" }).notNull().default(false),
  owner: text("owner").notNull(),
  summary: text("summary").notNull(),
  nextAction: text("next_action"),
  sourceRef: text("source_ref"),
});

export const claimDocuments = sqliteTable("claim_documents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  claimId: text("claim_id").notNull(),
  name: text("name").notNull(),
  original: integer("original", { mode: "boolean" }).notNull(),
  status: text("status").$type<"received" | "requested" | "missing">().notNull(),
  holder: text("holder").notNull(),
  receivedDate: text("received_date"),
});

export const claimEvents = sqliteTable("claim_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  claimId: text("claim_id").notNull(),
  at: text("at").notNull(),
  actor: text("actor").notNull(),
  kind: text("kind").notNull(), // stage | document | approval | payment | note | guardrail
  text: text("text").notNull(),
});

export type Speaker = "settlement" | "insurer" | "check" | "relay" | "rm" | "rm_note";

export const messages = sqliteTable("negotiation_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  claimId: text("claim_id").notNull(),
  round: integer("round").notNull(),
  speaker: text("speaker").$type<Speaker>().notNull(),
  text: text("text").notNull(),
  offer: integer("offer"),
  at: text("at").notNull(),
  author: text("author"),
});

export const approvals = sqliteTable("approvals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  claimId: text("claim_id"),
  kind: text("kind").notNull(), // filing | settlement | policy_choice | payment | high_value | conflict | missing_original
  tier: integer("tier").notNull(),
  amount: integer("amount").notNull(),
  title: text("title").notNull(),
  detail: text("detail").notNull(),
  requestedAt: text("requested_at").notNull(),
  requestedBy: text("requested_by").notNull(),
  status: text("status").$type<"pending" | "approved" | "rejected">().notNull(),
  decidedAt: text("decided_at"),
  decidedBy: text("decided_by"),
  signature: text("signature"),
});

export const monthlyCosts = sqliteTable("monthly_costs", {
  month: text("month").primaryKey(), // YYYY-MM
  claimsWorked: integer("claims_worked").notNull(),
  haikuInput: integer("haiku_input").notNull(),
  haikuOutput: integer("haiku_output").notNull(),
  sonnetInput: integer("sonnet_input").notNull(),
  sonnetOutput: integer("sonnet_output").notNull(),
  modelCost: integer("model_cost").notNull(),
  staffHours: real("staff_hours").notNull(),
  staffCost: integer("staff_cost").notNull(),
  toolsCost: integer("tools_cost").notNull(),
  paymentFees: integer("payment_fees").notNull(),
  surveyFees: integer("survey_fees").notNull(),
  notes: text("notes"),
  updatedBy: text("updated_by").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const invoices = sqliteTable("invoices", {
  month: text("month").primaryKey(),
  claimsFiled: integer("claims_filed").notNull(),
  quota: integer("quota").notNull(),
  overageClaims: integer("overage_claims").notNull(),
  subscription: integer("subscription").notNull(),
  overage: integer("overage").notNull(),
  payoutsLanded: integer("payouts_landed").notNull(),
  claimableLanded: integer("claimable_landed").notNull(),
  baselineAmount: integer("baseline_amount").notNull(),
  aboveBaseline: integer("above_baseline").notNull(),
  outcomeShareRaw: integer("outcome_share_raw").notNull(),
  outcomeShare: integer("outcome_share").notNull(),
  capApplied: text("cap_applied"),
  total: integer("total").notNull(),
  status: text("status").$type<"draft" | "issued" | "paid">().notNull(),
});

export const auditLog = sqliteTable("audit_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  at: text("at").notNull(),
  actor: text("actor").notNull(),
  actorType: text("actor_type").$type<"agent" | "check" | "user" | "system">().notNull(),
  action: text("action").notNull(),
  claimId: text("claim_id"),
  detail: text("detail").notNull(),
  severity: text("severity").$type<"info" | "warn" | "block">().notNull(),
});

export const autonomyEvents = sqliteTable("autonomy_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  at: text("at").notNull(),
  agent: text("agent").notNull(),
  direction: text("direction").$type<"up" | "down" | "start">().notNull(),
  band: text("band").notNull(),
  reason: text("reason").notNull(),
});

export const systemState = sqliteTable("system_state", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type Claim = typeof claims.$inferSelect;
export type Policy = typeof policies.$inferSelect;
export type Insurer = typeof insurers.$inferSelect;
export type Approval = typeof approvals.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type MonthlyCost = typeof monthlyCosts.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type AuditEntry = typeof auditLog.$inferSelect;

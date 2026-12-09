import "server-only";
import { sqlite } from "@/db";
import type { ScanResult } from "./engine";

/**
 * State for the live agent workspace (/agent). Kept apart from the seeded
 * history so a run can be reset to a clean state, the way the prototype was
 * re-run from a clean memory file before each recording.
 */
sqlite.exec(`
create table if not exists agent_runs (
  id integer primary key autoincrement,
  at text not null,
  actor text not null,
  trigger text not null,
  result text not null,
  report text,
  report_model text
);
create table if not exists agent_records (
  id integer primary key autoincrement,
  run_id integer not null,
  at text not null,
  shipment_id text,
  kind text not null,
  action text not null,
  amount integer not null,
  approved_by text not null,
  tier integer not null,
  undo_by text,
  reversed_at text,
  reversed_by text,
  detail text
);
create table if not exists agent_payments (
  id integer primary key autoincrement,
  date text not null,
  shipment_id text not null,
  payee text not null,
  report text not null,
  amount integer not null,
  approved_by text not null,
  synthetic integer not null default 0
);
create table if not exists agent_checks (
  id integer primary key autoincrement,
  run_id integer not null,
  at text not null,
  shipment_id text not null,
  payee text not null,
  report text not null,
  amount integer not null,
  result text not null,
  lines text not null,
  expected text not null,
  approved_by text
);
create table if not exists agent_negotiations (
  id integer primary key autoincrement,
  run_id integer not null,
  shipment_id text not null,
  policy_id text not null,
  scenario text not null,
  max_authority integer not null,
  claimable integer not null,
  walk_away integer not null,
  status text not null,
  result_amount integer,
  started_at text not null,
  model text
);
create table if not exists agent_messages (
  id integer primary key autoincrement,
  negotiation_id integer not null,
  round integer not null,
  speaker text not null,
  text text not null,
  offer integer,
  at text not null
);
`);

/** Wall-clock time in Taipei, "2026-12-09 14:05". */
export function nowTaipei(offsetHours = 0) {
  const d = new Date(Date.now() + offsetHours * 3600_000);
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

export type Run = { id: number; at: string; actor: string; trigger: string; result: ScanResult; report: string | null; reportModel: string | null };
export type RecordKind =
  | "policy_choice"
  | "figure_choice"
  | "tier3_clear"
  | "release"
  | "docs_received"
  | "filing"
  | "settlement"
  | "payout"
  | "verify"
  | "reversal";
export type ActionRecord = {
  id: number;
  runId: number;
  at: string;
  shipmentId: string | null;
  kind: RecordKind;
  action: string;
  amount: number;
  approvedBy: string;
  tier: number;
  undoBy: string | null;
  reversedAt: string | null;
  reversedBy: string | null;
  detail: string | null;
};
export type Payment = { id: number; date: string; shipmentId: string; payee: string; report: string; amount: number; approvedBy: string; synthetic: number };
export type Negotiation = {
  id: number;
  runId: number;
  shipmentId: string;
  policyId: string;
  scenario: string;
  maxAuthority: number;
  claimable: number;
  walkAway: number;
  status: "open" | "proposed" | "rejected_by_check" | "no_deal" | "signed";
  resultAmount: number | null;
  startedAt: string;
  model: string | null;
};
export type AgentMessage = { id: number; negotiationId: number; round: number; speaker: "settlement" | "insurer" | "check" | "relay"; text: string; offer: number | null; at: string };

const camel = <T,>(row: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(row).map(([k, v]) => [k.replace(/_(\w)/g, (_, c) => c.toUpperCase()), v])) as T;

export function latestRun(): Run | null {
  const r = sqlite.prepare("select * from agent_runs order by id desc limit 1").get() as Record<string, unknown> | undefined;
  if (!r) return null;
  const run = camel<Run & { result: string }>(r);
  return { ...run, result: JSON.parse(run.result as unknown as string) as ScanResult };
}

export function saveRun(actor: string, trigger: string, result: ScanResult) {
  const info = sqlite.prepare("insert into agent_runs (at, actor, trigger, result) values (?, ?, ?, ?)").run(nowTaipei(), actor, trigger, JSON.stringify(result));
  return Number(info.lastInsertRowid);
}

export function saveReport(runId: number, report: string, model: string) {
  sqlite.prepare("update agent_runs set report = ?, report_model = ? where id = ?").run(report, model, runId);
}

export function records(runId: number, shipmentId?: string): ActionRecord[] {
  const rows = shipmentId
    ? sqlite.prepare("select * from agent_records where run_id = ? and shipment_id = ? order by id").all(runId, shipmentId)
    : sqlite.prepare("select * from agent_records where run_id = ? order by id").all(runId);
  return (rows as Record<string, unknown>[]).map((r) => camel<ActionRecord>(r));
}

export function addRecord(r: Omit<ActionRecord, "id" | "reversedAt" | "reversedBy" | "at"> & { at?: string }) {
  const info = sqlite
    .prepare("insert into agent_records (run_id, at, shipment_id, kind, action, amount, approved_by, tier, undo_by, detail) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(r.runId, r.at ?? nowTaipei(), r.shipmentId, r.kind, r.action, r.amount, r.approvedBy, r.tier, r.undoBy, r.detail);
  return Number(info.lastInsertRowid);
}

export function getRecord(id: number) {
  const r = sqlite.prepare("select * from agent_records where id = ?").get(id) as Record<string, unknown> | undefined;
  return r ? camel<ActionRecord>(r) : null;
}

export function markReversed(id: number, by: string) {
  sqlite.prepare("update agent_records set reversed_at = ?, reversed_by = ? where id = ?").run(nowTaipei(), by, id);
}

/** The live (not reversed) record of a kind for a claim, newest first. */
export function active(list: ActionRecord[], kind: RecordKind) {
  return [...list].reverse().find((r) => r.kind === kind && !r.reversedAt) ?? null;
}

export const SYNTHETIC_LEDGER: Omit<Payment, "id">[] = [
  { date: "2026-11-02", shipmentId: "SH1115", payee: "SGS Taiwan", report: "survey report", amount: 4500, approvedBy: "automatic (Cell 6 limits)", synthetic: 1 },
  { date: "2026-11-04", shipmentId: "SH1128", payee: "Intertek Taiwan", report: "survey report", amount: 3800, approvedBy: "automatic (Cell 6 limits)", synthetic: 1 },
  { date: "2026-11-06", shipmentId: "SH1101", payee: "Registered notary", report: "loss certificate", amount: 1500, approvedBy: "automatic (Cell 6 limits)", synthetic: 1 },
];

export function payments(): Payment[] {
  const rows = sqlite.prepare("select * from agent_payments order by date, id").all() as Record<string, unknown>[];
  if (!rows.length) {
    const ins = sqlite.prepare("insert into agent_payments (date, shipment_id, payee, report, amount, approved_by, synthetic) values (?, ?, ?, ?, ?, ?, ?)");
    for (const p of SYNTHETIC_LEDGER) ins.run(p.date, p.shipmentId, p.payee, p.report, p.amount, p.approvedBy, p.synthetic);
    return payments();
  }
  return rows.map((r) => camel<Payment>(r));
}

export function addPayment(p: Omit<Payment, "id" | "synthetic">) {
  sqlite.prepare("insert into agent_payments (date, shipment_id, payee, report, amount, approved_by, synthetic) values (?, ?, ?, ?, ?, ?, 0)").run(p.date, p.shipmentId, p.payee, p.report, p.amount, p.approvedBy);
}

export function negotiationFor(runId: number, shipmentId: string): Negotiation | null {
  const r = sqlite.prepare("select * from agent_negotiations where run_id = ? and shipment_id = ? order by id desc limit 1").get(runId, shipmentId) as Record<string, unknown> | undefined;
  return r ? camel<Negotiation>(r) : null;
}

export function startNegotiation(n: Omit<Negotiation, "id" | "status" | "resultAmount" | "startedAt">) {
  const info = sqlite
    .prepare("insert into agent_negotiations (run_id, shipment_id, policy_id, scenario, max_authority, claimable, walk_away, status, started_at, model) values (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)")
    .run(n.runId, n.shipmentId, n.policyId, n.scenario, n.maxAuthority, n.claimable, n.walkAway, nowTaipei(), n.model);
  return Number(info.lastInsertRowid);
}

export function setNegotiation(id: number, status: Negotiation["status"], resultAmount: number | null = null) {
  sqlite.prepare("update agent_negotiations set status = ?, result_amount = ? where id = ?").run(status, resultAmount, id);
}

export function agentMessages(negotiationId: number): AgentMessage[] {
  return (sqlite.prepare("select * from agent_messages where negotiation_id = ? order by id").all(negotiationId) as Record<string, unknown>[]).map((r) => camel<AgentMessage>(r));
}

export function addAgentMessage(m: Omit<AgentMessage, "id" | "at">) {
  sqlite.prepare("insert into agent_messages (negotiation_id, round, speaker, text, offer, at) values (?, ?, ?, ?, ?, ?)").run(m.negotiationId, m.round, m.speaker, m.text, m.offer, nowTaipei());
}

export type PaymentCheckRow = {
  id: number;
  runId: number;
  at: string;
  shipmentId: string;
  payee: string;
  report: string;
  amount: number;
  result: "APPROVED" | "HELD" | "DECLINED";
  lines: string; // JSON CheckLine[]
  expected: string;
  approvedBy: string | null;
};

export function addCheck(c: Omit<PaymentCheckRow, "id" | "at">) {
  const info = sqlite
    .prepare("insert into agent_checks (run_id, at, shipment_id, payee, report, amount, result, lines, expected, approved_by) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(c.runId, nowTaipei(), c.shipmentId, c.payee, c.report, c.amount, c.result, c.lines, c.expected, c.approvedBy);
  return Number(info.lastInsertRowid);
}

export function updateCheck(id: number, result: PaymentCheckRow["result"], lines: string, approvedBy: string | null) {
  sqlite.prepare("update agent_checks set result = ?, lines = ?, approved_by = ?, at = ? where id = ?").run(result, lines, approvedBy, nowTaipei(), id);
}

export function checksFor(runId: number, shipmentId?: string): PaymentCheckRow[] {
  const rows = shipmentId
    ? sqlite.prepare("select * from agent_checks where run_id = ? and shipment_id = ? order by id").all(runId, shipmentId)
    : sqlite.prepare("select * from agent_checks where run_id = ? order by id").all(runId);
  return (rows as Record<string, unknown>[]).map((r) => camel<PaymentCheckRow>(r));
}

export function getCheck(id: number) {
  const r = sqlite.prepare("select * from agent_checks where id = ?").get(id) as Record<string, unknown> | undefined;
  return r ? camel<PaymentCheckRow>(r) : null;
}

/** Back to a clean state: no runs, no records, the three synthetic ledger rows. */
export function resetAgent() {
  sqlite.exec("delete from agent_checks; delete from agent_messages; delete from agent_negotiations; delete from agent_records; delete from agent_runs; delete from agent_payments;");
  payments();
}

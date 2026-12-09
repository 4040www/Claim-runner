import type { Permission } from "@/lib/permissions";

export type Section = {
  href: string;
  label: string;
  short: string;
  color: string;
  permission: Permission;
  blurb: string;
  group: NavGroup;
};

export type NavGroup = "claims" | "business";
export const GROUP_LABEL: Record<NavGroup, string> = { claims: "Claims", business: "Business" };

export const SECTIONS: Section[] = [
  { href: "/", label: "Overview", short: "Overview", color: "var(--yellow)", permission: "claims:view", blurb: "Today at a glance", group: "claims" },
  { href: "/claims", label: "Claims", short: "Claims", color: "var(--orange)", permission: "claims:view", blurb: "Every claim since July 2024", group: "claims" },
  { href: "/desk", label: "Risk Manager Desk", short: "Desk", color: "var(--green)", permission: "claims:view", blurb: "Tracked negotiations and take-overs", group: "claims" },
  { href: "/approvals", label: "Approvals", short: "Approvals", color: "var(--teal)", permission: "approvals:view", blurb: "Tier 2 and Tier 3 sign-offs", group: "claims" },
  { href: "/costs", label: "Costs", short: "Costs", color: "var(--blue)", permission: "costs:view", blurb: "Monthly cost ledger", group: "business" },
  { href: "/analytics", label: "Analytics", short: "Analytics", color: "var(--purple)", permission: "analytics:view", blurb: "Recovery, cost and performance", group: "business" },
  { href: "/billing", label: "Billing", short: "Billing", color: "var(--brown)", permission: "billing:view", blurb: "Invoices and payout reconciliation", group: "business" },
  { href: "/insurers", label: "Insurers & Policies", short: "Insurers", color: "var(--olive)", permission: "claims:view", blurb: "Cover, deadlines and scorecards", group: "business" },
  { href: "/audit", label: "Audit & Autonomy", short: "Audit", color: "var(--slate)", permission: "audit:view", blurb: "Every action and guardrail", group: "business" },
];

export function sectionFor(pathname: string) {
  if (pathname === "/") return SECTIONS[0];
  return SECTIONS.slice(1).find((s) => pathname.startsWith(s.href)) ?? SECTIONS[0];
}

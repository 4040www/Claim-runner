import type { Role } from "@/lib/auth";

export type Permission =
  | "claims:view"
  | "agent:run"
  | "claims:track"
  | "claims:note"
  | "desk:takeover"
  | "approvals:view"
  | "approvals:decide"
  | "costs:view"
  | "costs:edit"
  | "billing:view"
  | "analytics:view"
  | "audit:view"
  | "killswitch"
  | "users:manage";

const MATRIX: Record<Role, Permission[]> = {
  risk_manager: [
    "claims:view", "agent:run", "claims:track", "claims:note", "desk:takeover", "approvals:view", "approvals:decide",
    "costs:view", "costs:edit", "billing:view", "analytics:view", "audit:view", "killswitch",
  ],
  risk_staff: ["claims:view", "agent:run", "claims:track", "claims:note", "approvals:view", "analytics:view", "audit:view"],
  finance: ["claims:view", "approvals:view", "costs:view", "costs:edit", "billing:view", "analytics:view", "audit:view"],
  admin: ["claims:view", "approvals:view", "costs:view", "billing:view", "analytics:view", "audit:view", "users:manage"],
};

export function can(role: Role, p: Permission) {
  return MATRIX[role]?.includes(p) ?? false;
}

export const ROLE_LABEL: Record<Role, string> = {
  risk_manager: "Risk manager",
  risk_staff: "Risk staff",
  finance: "Finance",
  admin: "Administrator",
};

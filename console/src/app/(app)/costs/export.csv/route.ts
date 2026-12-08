import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import type { Role } from "@/lib/auth";
import { allCosts } from "@/db/queries";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  const role = (session?.user as { role?: Role } | undefined)?.role;
  if (!session || !role || !can(role, "costs:view")) return new Response("Not allowed", { status: 403 });
  const rows = allCosts();
  const cols = ["month", "claimsWorked", "haikuInput", "haikuOutput", "sonnetInput", "sonnetOutput", "modelCost", "staffHours", "staffCost", "toolsCost", "paymentFees", "surveyFees", "notes", "updatedBy", "updatedAt"] as const;
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
  return new Response(body, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="claimrunner-monthly-costs.csv"' },
  });
}

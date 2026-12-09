import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getSystemState, pendingApprovalCount } from "@/db/queries";
import { can, ROLE_LABEL } from "@/lib/permissions";
import { GROUP_LABEL, SECTIONS, type NavGroup } from "@/lib/nav";
import { getYear } from "@/lib/year";
import { AgentLink, SectionNav } from "@/components/shell/nav";
import { YearPicker } from "@/components/shell/year-picker";
import { FreezeControl } from "@/components/shell/freeze";
import { UserMenu } from "@/components/shell/user-menu";
import { Dot } from "@/components/ui";
import { dateTime } from "@/lib/format";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const state = await getSystemState();
  const approvals = pendingApprovalCount();
  const year = await getYear();
  const visible = SECTIONS.filter((s) => can(user.role, s.permission));
  const groups = (Object.keys(GROUP_LABEL) as NavGroup[])
    .map((key) => ({
      key,
      label: GROUP_LABEL[key],
      sections: visible
        .filter((s) => s.group === key)
        .map(({ href, short, color }) => ({ href, short, color, count: href === "/approvals" ? approvals : undefined })),
    }))
    .filter((g) => g.sections.length);

  return (
    <div className="mx-auto min-h-dvh max-w-[110rem]">
      <header className="px-5 pt-6 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-center gap-x-10 gap-y-4 border-b border-rule-strong pb-5">
          <Link href="/" className="flex items-center gap-4 rounded-sm">
            <span className="font-sans text-[1.45rem] font-extrabold tracking-[0.3em] [font-stretch:90%]">CLAIMRUNNER</span>
            <span className="label hidden leading-tight sm:block">
              Risk operations
              <br />
              console
            </span>
          </Link>
          <YearPicker year={year} />
          <div className="ml-auto flex items-center gap-3">
            {can(user.role, "agent:run") && <AgentLink />}
            {can(user.role, "killswitch") && <FreezeControl frozen={state.frozen} />}
            <UserMenu name={user.name} role={ROLE_LABEL[user.role]} email={user.email} isAdmin={can(user.role, "users:manage")} />
          </div>
        </div>
        <SectionNav groups={groups} />
      </header>

      {state.frozen && (
        <div role="status" className="mx-5 mt-4 flex flex-wrap items-center gap-3 rounded-[4px] border border-red bg-red-soft px-4 py-3 text-sm sm:mx-8 lg:mx-12">
          <Dot color="var(--red)" />
          <strong className="font-semibold">ClaimRunner is frozen.</strong>
          <span className="text-ink-2">
            The virtual-card token is revoked and the negotiation relay is stopped
            {state.frozenBy ? ` (by ${state.frozenBy}${state.frozenAt ? `, ${dateTime(state.frozenAt)}` : ""})` : ""}. Agents report NO DEAL on open sessions.
          </span>
        </div>
      )}

      <main id="main" className="px-5 pt-10 pb-24 sm:px-8 lg:px-12">
        {children}
      </main>
    </div>
  );
}

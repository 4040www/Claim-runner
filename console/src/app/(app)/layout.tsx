import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getSystemState, pendingApprovalCount, recentScans } from "@/db/queries";
import { can, ROLE_LABEL } from "@/lib/permissions";
import { SECTIONS } from "@/lib/nav";
import { SectionNav, BinderTabs } from "@/components/shell/nav";
import { FreezeControl } from "@/components/shell/freeze";
import { UserMenu } from "@/components/shell/user-menu";
import { Dot } from "@/components/ui";
import { dateTime } from "@/lib/format";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const state = await getSystemState();
  const approvals = pendingApprovalCount();
  const lastScan = recentScans(1)[0];
  const sections = SECTIONS.filter((s) => can(user.role, s.permission)).map(({ href, label, short, color }) => ({ href, label, short, color }));

  return (
    <div className="relative flex min-h-dvh">
      {/* binder edge: ring holes and the manual's spine label */}
      <aside aria-hidden className="sticky top-0 hidden h-dvh w-14 shrink-0 flex-col items-center justify-between border-r border-rule py-10 xl:flex">
        <span className="size-7 rounded-full border border-rule-strong/40 bg-paper-sunk shadow-[inset_1px_2px_3px_rgb(0_0_0/0.25)]" />
        <span className="label whitespace-nowrap text-ink-3 [writing-mode:vertical-rl] rotate-180">ClaimRunner operations manual · version 2026.12</span>
        <span className="size-7 rounded-full border border-rule-strong/40 bg-paper-sunk shadow-[inset_1px_2px_3px_rgb(0_0_0/0.25)]" />
      </aside>

      <div className="min-w-0 flex-1 lg:pr-16">
        <header className="px-5 pt-6 sm:px-8 lg:px-12">
          <div className="flex flex-wrap items-center gap-x-10 gap-y-5 border-b border-rule-strong pb-5">
            <Link href="/" className="flex items-center gap-4 rounded-sm">
              <span className="font-sans text-[1.45rem] font-extrabold tracking-[0.3em] [font-stretch:90%]">CLAIMRUNNER</span>
              <span className="label hidden leading-tight sm:block">Risk operations<br />console</span>
            </Link>

            <dl className="order-3 flex w-full flex-wrap items-center gap-x-8 gap-y-3 2xl:order-none 2xl:w-auto 2xl:flex-1 2xl:justify-center">
              <div className="min-w-0">
                <dt className="label text-[0.66rem]">Agent status</dt>
                <dd className="mt-1 flex items-center gap-2 font-mono text-[0.78rem]">
                  <Dot color={state.frozen ? "var(--red)" : "var(--green)"} />
                  {state.frozen ? "Frozen: both agents stopped" : "Both agents running at A.3"}
                </dd>
              </div>
              <div className="hidden h-9 w-px bg-rule-strong/50 md:block" />
              <div className="min-w-0">
                <dt className="label text-[0.66rem]">Nightly scan</dt>
                <dd className="mt-1 flex items-center gap-2 font-mono text-[0.78rem]">
                  <Dot color="var(--yellow)" />
                  {lastScan ? `${dateTime(lastScan.at)} · ${lastScan.detail.split("; ")[1]?.replace(".", "") ?? "done"}` : "Not run yet"}
                </dd>
              </div>
              <div className="hidden h-9 w-px bg-rule-strong/50 md:block" />
              <div className="min-w-0">
                <dt className="label text-[0.66rem]">Approvals</dt>
                <dd className="mt-1 flex items-center gap-2 font-mono text-[0.78rem]">
                  <Dot color={approvals ? "var(--orange)" : "var(--green)"} />
                  <Link href="/approvals" className="underline decoration-rule-strong/40 hover:decoration-ink">
                    {approvals} waiting for a signature
                  </Link>
                </dd>
              </div>
            </dl>

            <div className="ml-auto flex items-center gap-3">
              {can(user.role, "killswitch") && <FreezeControl frozen={state.frozen} />}
              <UserMenu name={user.name} role={ROLE_LABEL[user.role]} email={user.email} isAdmin={can(user.role, "users:manage")} />
            </div>
          </div>
          <SectionNav sections={sections} />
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

        <main id="main" className="px-5 pt-10 pb-24 sm:px-8 lg:px-12">{children}</main>
      </div>

      <BinderTabs sections={sections} />
    </div>
  );
}

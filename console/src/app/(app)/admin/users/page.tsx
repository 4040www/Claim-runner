import { sqlite } from "@/db";
import { requirePermission } from "@/lib/session";
import { ROLES } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/permissions";
import { PageHeader, SectionRule, Sheet } from "@/components/ui";
import { setUserRole, revokeSessions } from "@/app/actions";
import { NewUserForm } from "@/components/new-user-form";
import { date } from "@/lib/format";

export const metadata = { title: "Users and access" };

type U = { id: string; name: string; email: string; role: string; title: string; createdAt: string; sessions: number; lastSeen: string | null };

export default async function UsersPage() {
  const me = await requirePermission("users:manage");
  const users = sqlite
    .prepare(
      `select u.id, u.name, u.email, u.role, u.title, u.createdAt,
        (select count(*) from session s where s."userId" = u.id and s."expiresAt" > ?) as sessions,
        (select max(s."updatedAt") from session s where s."userId" = u.id) as lastSeen
       from user u order by u.createdAt`,
    )
    .all(new Date().toISOString()) as U[];

  return (
    <>
      <PageHeader
        title="Users and access"
        color="var(--slate)"
        meta={<span className="label">Administrators only</span>}
        lede="Only people with an account here can open the console. Sign-up is closed; an administrator creates each account and picks its role."
      />
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <section className="min-w-0">
          <SectionRule title="People" action={<span className="label">{users.length}</span>} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[48rem] text-sm">
              <thead>
                <tr className="border-b border-rule-strong">
                  {["Person", "Role", "Active sessions", "Created", ""].map((h) => (
                    <th key={h} className="label px-3 py-3 text-left text-[0.62rem] font-normal">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-rule">
                    <td className="px-3 py-3">
                      <div className="font-medium">{u.name}</div>
                      <div className="text-[0.78rem] text-ink-2">{u.email}</div>
                    </td>
                    <td className="px-3 py-3">
                      <form action={setUserRole} className="flex gap-2">
                        <input type="hidden" name="id" value={u.id} />
                        <label className="sr-only" htmlFor={`role-${u.id}`}>Role for {u.name}</label>
                        <select id={`role-${u.id}`} name="role" defaultValue={u.role} className="field h-9 min-h-0 py-1" disabled={u.id === me.id}>
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABEL[r]}
                            </option>
                          ))}
                        </select>
                        {u.id !== me.id && <button className="label rounded-[4px] border border-rule-strong px-2 hover:bg-paper-sunk">Save</button>}
                      </form>
                    </td>
                    <td className="num px-3 py-3">{u.sessions}</td>
                    <td className="num px-3 py-3 text-ink-2">{date(u.createdAt)}</td>
                    <td className="px-3 py-3 text-right">
                      {u.sessions > 0 && u.id !== me.id && (
                        <form action={revokeSessions}>
                          <input type="hidden" name="id" value={u.id} />
                          <button className="label text-red hover:underline">Sign out everywhere</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <aside>
          <SectionRule title="Add a person" />
          <Sheet className="p-5">
            <NewUserForm roles={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} />
          </Sheet>
        </aside>
      </div>
    </>
  );
}

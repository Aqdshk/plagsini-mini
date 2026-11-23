import Link from "next/link";
import { desc, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { AdminNav } from "@/components/admin-nav";
import { CreateUserForm } from "@/components/user-admin";
import { Card, PageTitle, SectionLabel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";

/** Every user account, searchable, with a form to create one. */
export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  // Matched literally: % and _ are not wildcards here.
  const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;

  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      phone: users.phone,
      plate: users.plate,
      active: users.active,
      chargers: sql<number>`(select count(*)::int from "charger_members" cm where cm."user_id" = "users"."id")`,
    })
    .from(users)
    .where(q ? or(ilike(users.username, like), ilike(users.phone, like), ilike(users.plate, like)) : undefined)
    .orderBy(desc(users.createdAt))
    .limit(200);

  return (
    <main className="app-panel mx-auto max-w-4xl px-5 pb-20 pt-8">
      <PageTitle eyebrow="Administration" title="Users" />
      <AdminNav active="users" />

      <form className="rise mt-7 flex gap-3" action="/admin/users">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search username, phone or plate"
          className="neu-inset min-w-0 flex-1 rounded-[16px] px-4 py-3 text-[0.9375rem] text-[var(--color-ink)] outline-none"
        />
        <button type="submit" className="neu-sm neu-press rounded-[16px] px-5 text-[0.875rem] font-bold text-[var(--color-ink)]">
          Search
        </button>
      </form>

      <div className="surface neu mt-5 overflow-hidden rounded-[24px]">
        {rows.length === 0 ? (
          <p className="px-5 py-8 text-center text-[0.875rem] text-[var(--color-ink-muted)]">
            {q ? "No user matches that search." : "No users yet."}
          </p>
        ) : (
          rows.map((u) => (
            <Link
              key={u.id}
              href={`/admin/users/${u.id}`}
              className="flex items-center justify-between gap-3 border-b border-[var(--color-line)] px-5 py-4 last:border-0"
            >
              <div className="min-w-0">
                <div className="truncate text-[0.9375rem] font-semibold text-[var(--color-ink)]">
                  {u.username}
                  {u.active ? null : (
                    <span className="ml-2 text-[0.6875rem] uppercase tracking-[0.08em] text-[var(--color-fault-ink)]">disabled</span>
                  )}
                </div>
                <div className="truncate text-[0.75rem] text-[var(--color-ink-muted)]">
                  {u.phone} · {u.plate}
                </div>
              </div>
              <span className="shrink-0 text-[0.75rem] text-[var(--color-ink-soft)]">
                {u.chargers} {u.chargers === 1 ? "charger" : "chargers"} →
              </span>
            </Link>
          ))
        )}
      </div>

      <section className="mt-10">
        <SectionLabel className="mb-3">Create a user</SectionLabel>
        <Card index={2} className="p-5">
          <CreateUserForm />
        </Card>
      </section>
    </main>
  );
}

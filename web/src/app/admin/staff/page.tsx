import { AdminNav } from "@/components/admin-nav";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { staff } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { AddStaffForm, StaffList } from "@/components/staff-admin";
import { Card, PageTitle } from "@/components/ui";

export default async function StaffAdminPage() {
  const me = await requireAdmin();

  const rows = await db
    .select({
      id: staff.id,
      name: staff.name,
      email: staff.email,
      plate: staff.plate,
      phone: staff.phone,
      role: staff.role,
      active: staff.active,
    })
    .from(staff)
    .orderBy(asc(staff.name));

  const admins = rows.filter((r) => r.role === "admin" && r.active).length;

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-3xl px-5 pb-20 pt-8">
      <PageTitle eyebrow="Administration" title="Staff" />
      <p className="rise mt-3 text-[0.875rem] text-[var(--color-ink-muted)]">
        Staff can also register themselves from the app. Accounts here are never
        deleted, only deactivated, so past charging records stay intact.
      </p>
      <AdminNav active="staff" />

      {/* Same strip as History and the charging report. It was bare text on the
          page here, which read as a different kind of screen for no reason. */}
      <div
        className="surface rise mt-8 grid grid-cols-3 gap-px overflow-hidden rounded-[20px] bg-[var(--color-line)] shadow-[0_18px_44px_rgba(0,0,0,0.28)]"
        style={{ "--index": 2 } as React.CSSProperties}
      >
        {[
          { label: "Registered", value: rows.length },
          { label: "Active", value: rows.filter((r) => r.active).length },
          { label: "Admins", value: admins },
        ].map((s) => (
          <div key={s.label} className="bg-[var(--color-surface)] px-4 py-5">
            <div className="text-[0.625rem] font-medium uppercase tracking-[0.1em] text-[var(--color-ink-muted)]">
              {s.label}
            </div>
            <div className="mt-1.5 tnum font-[family-name:var(--font-geist-mono)] text-[1.375rem] leading-none text-[var(--color-ink)]">
              {s.value}
            </div>
          </div>
        ))}
      </div>

      <h2 className="rise mt-10 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">
        Accounts
      </h2>
      <p className="mt-1 text-[0.75rem] text-[var(--color-ink-muted)]">
        Tap a name to edit, reset a password, or deactivate.
      </p>
      <StaffList rows={rows} meId={me.id} />

      <h2 className="rise mt-10 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">
        Add a staff member
      </h2>
      <Card index={3} className="mt-4 p-5">
        <AddStaffForm />
      </Card>
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { canStart, getBay } from "@/lib/chargers";
import { Button, Card, PageTitle } from "@/components/ui";
import { LiveStartButton, LiveStatusBadge } from "@/components/live-bay";
import { requireStaff } from "@/lib/auth";

export default async function ChargerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireStaff();
  const { id } = await params;
  const charger = await getBay(id);
  if (!charger) notFound();
  const initial = { status: charger.status, startable: canStart(charger.status) };

  return (
    <main className="app-panel mx-auto flex min-h-dvh max-w-lg flex-col justify-between px-5 pb-12 pt-8">
      <div>
        <PageTitle eyebrow={charger.id} title={charger.name} />

        <Card index={1} className="mt-8 divide-y divide-[var(--color-line)]">
          <div className="flex items-center justify-between px-5 py-4">
            <span className="text-[0.8125rem] text-[var(--color-ink-muted)]">Status</span>
            <LiveStatusBadge id={charger.id} initial={initial} />
          </div>
          {[
            { label: "Location", value: charger.location },
            { label: "Connector", value: charger.connectorType, mono: true },
            { label: "Max power", value: `${charger.maxPowerKw} kW`, mono: true },
          ].map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-4 px-5 py-4">
              <span className="shrink-0 text-[0.8125rem] text-[var(--color-ink-muted)]">
                {row.label}
              </span>
              <span
                className={`text-right text-[0.875rem] text-[var(--color-ink)] ${
                  row.mono ? "font-[family-name:var(--font-geist-mono)]" : ""
                }`}
              >
                {row.value}
              </span>
            </div>
          ))}
        </Card>

        <p
          className="rise mt-6 text-[0.8125rem] leading-[1.6] text-[var(--color-ink-muted)]"
          style={{ "--index": 2 } as React.CSSProperties}
        >
          There is no charge limit: the session runs until you stop it or the
          vehicle is full.
        </p>
      </div>

      <div className="rise mt-10 space-y-3" style={{ "--index": 3 } as React.CSSProperties}>
        <LiveStartButton id={charger.id} initial={initial} />
        <Link href="/chargers" className="block">
          <Button variant="ghost">Back</Button>
        </Link>
      </div>
    </main>
  );
}

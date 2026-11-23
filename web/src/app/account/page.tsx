import { guestChargingAction, removeMemberAction, userLogoutAction } from "@/app/actions/account";
import { ConfirmSubmit, PasswordForm, ProfileForm, RateForm, ShareForm, SwitchButton } from "@/components/account-forms";
import { TabBar } from "@/components/tab-bar";
import { BrandBar, Card, PageTitle, SectionLabel, StatusBadge } from "@/components/ui";
import { membersOf, myChargers } from "@/lib/membership";
import { rm } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { requireUser } from "@/lib/users";

/** The person's profile, password, and the chargers paired to them. */
export default async function AccountPage() {
  const user = await requireUser("/account");
  const [site, chargers] = await Promise.all([getSettings(), myChargers(user.id)]);
  const paired = await Promise.all(chargers.map(async (c) => ({ charger: c, members: await membersOf(c.id) })));

  return (
    <main className="app-panel mx-auto max-w-lg px-5 pt-6">
      <BrandBar siteName={site.siteName} />
      <div className="mt-8">
        <PageTitle eyebrow={`Hi, ${user.username}`} title="Account" />
      </div>

      <section className="mt-7">
        <SectionLabel className="mb-3 px-1">Your chargers</SectionLabel>
        {paired.length === 0 ? (
          <Card index={1} className="px-5 py-5 text-[0.875rem] leading-[1.6] text-[var(--color-ink-soft)]">
            No charger paired yet. Scan the QR code on your charger to pair it.
          </Card>
        ) : (
          <div className="space-y-5">
            {paired.map(({ charger, members }, i) => {
              const owner = charger.role === "owner";
              return (
                <Card key={charger.id} index={1 + i} className="px-5 py-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-[1.0625rem] font-bold text-[var(--color-ink)]">{charger.name}</div>
                      <div className="mt-0.5 text-[0.75rem] text-[var(--color-ink-muted)]">
                        {owner ? "You own this charger" : "Shared with you"} · {rm(charger.ratePerKwh)}/kWh
                      </div>
                      <div className="mt-2">
                        <StatusBadge status={charger.status} />
                      </div>
                    </div>
                    <form action={removeMemberAction}>
                      <input type="hidden" name="chargerId" value={charger.id} />
                      <input type="hidden" name="userId" value={user.id} />
                      <ConfirmSubmit
                        message={
                          owner
                            ? `Unpair ${charger.name}? Everyone you shared it with loses access too.`
                            : `Stop using ${charger.name}?`
                        }
                      >
                        {owner ? "Unpair" : "Leave"}
                      </ConfirmSubmit>
                    </form>
                  </div>

                  {owner ? (
                    <div className="mt-5 space-y-5">
                      <RateForm chargerId={charger.id} ratePerKwh={charger.ratePerKwh} />

                      <form action={guestChargingAction} className="neu-inset flex items-center justify-between gap-4 rounded-[18px] px-4 py-3.5">
                        <input type="hidden" name="chargerId" value={charger.id} />
                        <input type="hidden" name="on" value={charger.guestCharging ? "false" : "true"} />
                        <div className="min-w-0">
                          <div className="text-[0.875rem] font-semibold text-[var(--color-ink)]">Allow guests to charge</div>
                          <div className="text-[0.75rem] leading-[1.45] text-[var(--color-ink-muted)]">
                            {charger.guestCharging
                              ? "On: anyone who scans its QR can charge."
                              : "Off: only you and people you share with."}
                          </div>
                        </div>
                        <SwitchButton on={charger.guestCharging} label="Allow guests to charge" />
                      </form>

                      {members.some((m) => m.role !== "owner") ? (
                        <ul className="space-y-2">
                          {members
                            .filter((m) => m.role !== "owner")
                            .map((m) => (
                              <li key={m.userId} className="flex items-center justify-between gap-3">
                                <span className="truncate text-[0.875rem] font-semibold text-[var(--color-ink)]">{m.username}</span>
                                <form action={removeMemberAction}>
                                  <input type="hidden" name="chargerId" value={charger.id} />
                                  <input type="hidden" name="userId" value={m.userId} />
                                  <ConfirmSubmit message={`Remove ${m.username} from ${charger.name}?`}>Remove</ConfirmSubmit>
                                </form>
                              </li>
                            ))}
                        </ul>
                      ) : null}
                      <ShareForm chargerId={charger.id} />
                    </div>
                  ) : null}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <Card index={4} className="mt-7 px-5 py-6">
        <SectionLabel className="mb-4">Your details</SectionLabel>
        <ProfileForm username={user.username} phone={user.phone} plate={user.plate} />
      </Card>

      <Card index={5} className="mt-7 px-5 py-6">
        <SectionLabel className="mb-4">Password</SectionLabel>
        <PasswordForm />
      </Card>

      <form action={userLogoutAction} className="mt-8 text-center">
        <button type="submit" className="text-[0.875rem] font-semibold text-[var(--color-fault-ink)]">
          Sign out
        </button>
      </form>

      <TabBar active="account" />
    </main>
  );
}

import { logoutAction } from "@/app/actions/auth";

/** Owner sign-out, at the foot of the admin screens. */
export function SignOutButton() {
  return (
    <form action={logoutAction} className="mt-10 print:hidden">
      <button
        type="submit"
        className="text-[0.8125rem] font-medium text-[var(--color-ink-muted)] underline underline-offset-4 hover:text-[var(--color-ink)]"
      >
        Sign out
      </button>
    </form>
  );
}

import { LogOut } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { signOutAction } from "@/lib/auth/actions";
import { AccountNav } from "@/components/dashboard/account-nav";
import { accountNavItems } from "@/lib/account-nav";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/dashboard");
  const nav = accountNavItems(user.isAdmin);
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:grid lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-10">
      <aside className="mb-3 lg:mb-0">
        <div className="lg:sticky lg:top-24">
          <AccountNav items={nav} />
          <div className="mt-3 hidden items-center justify-between gap-2 px-3 lg:flex">
            <p className="min-w-0 truncate text-xs text-subtle">{user.email}</p>
          </div>
          <form action={signOutAction} className="mt-1 hidden lg:block">
            <button className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13.5px] text-muted transition hover:bg-surface-2 hover:text-bad">
              <LogOut className="size-4" /> Abmelden
            </button>
          </form>
        </div>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

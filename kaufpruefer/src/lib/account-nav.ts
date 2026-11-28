import type { AccountNavItem } from "@/components/dashboard/account-nav";

export function accountNavItems(isAdmin: boolean): AccountNavItem[] {
  return [
    { href: "/dashboard", label: "Übersicht", icon: "grid" },
    { href: "/dashboard/analyses", label: "Kaufberichte", icon: "file" },
    { href: "/finder", label: "Suchaufträge & Merkliste", icon: "search" },
    { href: "/dashboard/wallet", label: "Token-Wallet", icon: "card" },
    { href: "/dashboard/settings", label: "Datenschutz & Einstellungen", icon: "settings" },
    ...(isAdmin ? [{ href: "/admin", label: "Administration", icon: "shield" as const }] : []),
  ];
}

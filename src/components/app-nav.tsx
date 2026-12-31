"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/art";

// phone: false keeps a tab out of the five-slot phone bar (reached from Home there)
type Tab = { href: string; label: string; short: string; icon: IconName; parentOnly: boolean; phone?: false };

const TABS: Tab[] = [
  { href: "/", label: "Home", short: "Home", icon: "home", parentOnly: false },
  { href: "/recipes", label: "Meals", short: "Meals", icon: "meals", parentOnly: false },
  { href: "/vote", label: "Vote", short: "Vote", icon: "vote", parentOnly: false },
  { href: "/plan", label: "Plan the week", short: "Plan", icon: "calendar", parentOnly: true },
  { href: "/list", label: "Shopping list", short: "List", icon: "list", parentOnly: false },
  { href: "/stuff", label: "Our Stuff", short: "Stuff", icon: "stuff", parentOnly: false },
  { href: "/calendar", label: "Calendar", short: "Calendar", icon: "calendar", parentOnly: false, phone: false },
  { href: "/chores", label: "Chores", short: "Chores", icon: "list", parentOnly: false, phone: false },
  { href: "/points", label: "Points", short: "Points", icon: "star", parentOnly: false, phone: false },
];

// Phones get five tabs. Parents swap Vote for Plan there (voting stays a tap
// away from Home and Plan); kids keep Vote.
function phoneTabs(isParent: boolean) {
  return TABS.filter((t) => t.phone !== false && (isParent ? t.href !== "/vote" : !t.parentOnly));
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

// Desktop: website-style sidebar navigation
export function SideNav({ isParent }: { isParent: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-1.5">
      {TABS.filter((t) => isParent || !t.parentOnly).map((tab) => {
        const active = isActive(pathname, tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-full px-4 py-3 font-medium transition ${
              active ? "bg-sun text-ink" : "text-ink/80 hover:bg-canvas"
            }`}
          >
            <Icon name={tab.icon} className="size-[22px]" />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

// Mobile: app-style bottom tab bar
export function TabBar({ isParent }: { isParent: boolean }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 rounded-t-[1.75rem] bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgb(18_53_43/0.08)] lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl px-2 pt-2 pb-1">
        {phoneTabs(isParent).map((tab) => {
          const active = isActive(pathname, tab.href);
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className="flex flex-col items-center gap-1 py-1 text-[11px] font-semibold text-ink"
              >
                <span className={`flex h-8 w-14 items-center justify-center rounded-full transition ${active ? "bg-sun" : ""}`}>
                  <Icon name={tab.icon} className="size-[22px]" />
                </span>
                <span className={active ? "text-ink" : "text-muted"}>{tab.short}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

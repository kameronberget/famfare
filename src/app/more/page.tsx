import Link from "next/link";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { Icon, type IconName } from "@/components/art";
import { requireFamily } from "@/lib/dal";

export const metadata: Metadata = { title: "More · Famfare" };

type Tile = { href: string; label: string; detail: string; icon: IconName; tone: string; parentOnly?: boolean; kidOnly?: boolean };

// Everything that doesn't fit the phone's tab bar
const TILES: Tile[] = [
  { href: "/calendar", label: "Calendar", detail: "What's coming up", icon: "calendar", tone: "bg-sky-soft" },
  { href: "/chores", label: "Chores", detail: "Today's jobs and extra points", icon: "list", tone: "bg-pistachio" },
  { href: "/points", label: "Points", detail: "Levels, badges and the leaderboard", icon: "star", tone: "bg-sun-soft" },
  { href: "/stuff", label: "Our Stuff", detail: "The things we always rebuy", icon: "stuff", tone: "bg-lavender" },
  { href: "/rate", label: "Rate meals", detail: "Stars for this week's meals", icon: "star", tone: "bg-blush" },
  { href: "/vote", label: "Vote", detail: "Pick this week's meals", icon: "vote", tone: "bg-butter", parentOnly: true },
  { href: "/family", label: "Family settings", detail: "Kids, stores, email and calendar", icon: "home", tone: "bg-white", parentOnly: true },
  { href: "/who", label: "Switch profile", detail: "Who's using Famfare?", icon: "home", tone: "bg-white", kidOnly: true },
];

export default function MorePage() {
  return (
    <AppPage fallback="Loading…">
      <More />
    </AppPage>
  );
}

async function More() {
  const ctx = await requireFamily();
  const isParent = ctx.active.role === "parent";
  const tiles = TILES.filter((t) => (isParent ? !t.kidOnly : !t.parentOnly));
  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader title="More" />
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {tiles.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className={`flex h-full flex-col gap-3 rounded-[1.5rem] p-4 transition active:scale-[0.98] ${t.tone}`}>
              <span className="flex size-11 items-center justify-center rounded-full bg-white/80">
                <Icon name={t.icon} className="size-6" />
              </span>
              <span className="flex flex-col">
                <span className="font-display text-lg leading-tight">{t.label}</span>
                <span className="text-xs text-ink/70">{t.detail}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

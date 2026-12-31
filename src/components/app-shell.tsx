import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { Avatar, BrandMark, Logo } from "@/components/art";
import { SideNav, TabBar } from "@/components/app-nav";
import { OfflineBanner } from "@/components/pwa/offline-banner";
import { OfflineWarmup } from "@/components/pwa/service-worker";
import type { FamilyContext } from "@/lib/dal";

// Page frame for signed-in family pages. On desktop it's a website: a fixed
// sidebar and a wide content column. On phones it's an app: a compact top bar
// and a bottom tab bar. Family-specific content streams in behind Suspense.
export function AppPage({
  children,
  fallback,
  width = "wide",
}: {
  children: ReactNode;
  fallback?: string;
  width?: "wide" | "narrow";
}) {
  return (
    <div className="min-h-dvh bg-canvas lg:pl-72">
      <main
        className={`mx-auto flex w-full flex-col gap-6 px-5 pt-4 pb-32 lg:gap-8 lg:px-10 lg:pt-12 lg:pb-16 ${
          width === "narrow" ? "max-w-3xl" : "max-w-6xl"
        }`}
      >
        <Suspense fallback={<p className="pt-20 text-center text-muted">{fallback ?? "Loading…"}</p>}>
          {children}
        </Suspense>
      </main>
    </div>
  );
}

// Pages saved for offline use (the service worker keeps parent-only pages out)
const OFFLINE_PATHS = ["/", "/list", "/vote", "/recipes", "/stuff"];

export function FamilyChrome({ ctx }: { ctx: FamilyContext }) {
  const isParent = ctx.active.role === "parent";
  return (
    <>
      <OfflineBanner />

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-72 flex-col gap-10 border-r border-ink/5 bg-white px-6 py-8 lg:flex">
        <Link href="/" className="px-3">
          <Logo className="h-10 w-auto" />
        </Link>
        <SideNav isParent={isParent} />
        <div className="flex flex-col gap-3 px-3">
          <p className="text-sm font-semibold">{ctx.family.name}</p>
          <ul className="flex flex-wrap gap-2">
            {ctx.members.map((m) => (
              <li key={m.id}>
                <Link href="/who" title={`${m.display_name}${m.id === ctx.active.id ? " (using now)" : ""}`}>
                  <Avatar
                    member={m}
                    className={`size-10 ${m.id === ctx.active.id ? "ring-2 ring-table ring-offset-2" : ""}`}
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-auto flex flex-col gap-1 px-1">
          <Link href="/who" className="flex items-center gap-3 rounded-2xl p-2 hover:bg-canvas">
            <Avatar member={ctx.active} className="size-11" label={false} />
            <span className="flex flex-col leading-tight">
              <span className="font-semibold">{ctx.active.display_name}</span>
              <span className="text-xs text-muted">Switch profile</span>
            </span>
          </Link>
          {isParent && (
            <Link href="/family" className="rounded-2xl px-3 py-2 text-sm font-medium text-muted hover:bg-canvas">
              Family settings
            </Link>
          )}
        </div>
      </aside>

      {/* Phone top bar */}
      <header className="-mx-5 -mt-4 flex items-center justify-between px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-1 lg:hidden">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark className="size-9" />
          <span className="font-display text-lg leading-none">{ctx.family.name}</span>
        </Link>
        <div className="flex items-center gap-1">
          {isParent && (
            <Link href="/family" className="rounded-full px-3 py-2 text-sm font-semibold text-muted" aria-label="Family settings">
              Family
            </Link>
          )}
          <Link href="/who" aria-label={`Using Famfare as ${ctx.active.display_name}. Switch profile`}>
            <Avatar member={ctx.active} className="size-10" label={false} />
          </Link>
        </div>
      </header>

      <TabBar isParent={isParent} />
      <OfflineWarmup paths={OFFLINE_PATHS} />
    </>
  );
}

// Big page title in the display face, with optional actions on the right
export function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex items-start gap-4">
        {back && (
          <Link
            href={back.href}
            aria-label={back.label}
            className="mt-1 flex size-11 shrink-0 items-center justify-center rounded-full bg-white shadow-sm lg:mt-2 lg:size-12"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
        )}
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[2rem] leading-[1.05] lg:text-5xl">{title}</h1>
          {subtitle && <p className="text-muted lg:text-lg">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 lg:gap-3">{actions}</div>}
    </header>
  );
}

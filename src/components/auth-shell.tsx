import Link from "next/link";
import type { ReactNode } from "react";
import { Dish, Logo } from "@/components/art";

// Signed-out and setup screens. Desktop: a website-style split with the brand
// panel beside the form. Phones: the logo above a full-width form.
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-1 bg-warm lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-table p-14 text-white lg:flex">
        <Link href="/" className="relative z-10">
          <Logo variant="reverse" className="h-11 w-auto" />
        </Link>
        <div className="relative z-10 flex max-w-xl flex-col gap-6">
          <p className="font-display text-6xl leading-[0.98]">The meal planner your whole family votes on.</p>
          <p className="max-w-md text-lg text-mint">
            Kids pick the meals, parents skip the arguing and the list-making, and the groceries are ready to order.
          </p>
        </div>
        <div className="pointer-events-none absolute -top-28 -right-28 size-[24rem]" aria-hidden>
          <div className="gingham absolute inset-0 rounded-full" />
          <div className="absolute inset-[16%] flex items-center justify-center rounded-full bg-white">
            <Dish kind="tacos" className="size-[88%]" />
          </div>
        </div>
      </aside>

      <main className="flex flex-col justify-center px-6 pt-[max(env(safe-area-inset-top),2.5rem)] pb-12 lg:px-16">
        <div className="mx-auto flex w-full max-w-md flex-col gap-7">
          <Link href="/" className="lg:hidden">
            <Logo className="h-10 w-auto" />
          </Link>
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-4xl leading-tight lg:text-5xl">{title}</h1>
            {subtitle && <p className="text-lg text-muted">{subtitle}</p>}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

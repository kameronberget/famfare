import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Icon } from "@/components/art";
import { requireFamily } from "@/lib/dal";
import { Avatar } from "@/components/art";
import { SubmitButton } from "@/components/form";
import { ClearOfflinePages } from "@/components/pwa/service-worker";
import { signOut } from "../(auth)/actions";
import { ProfilePicker } from "./profile-picker";

export const metadata: Metadata = { title: "Who's voting? · Famfare" };

export default function WhoPage() {
  return (
    <main className="flex min-h-dvh flex-col bg-blush px-5 pt-[max(env(safe-area-inset-top),1.25rem)] pb-10 lg:px-16 lg:py-12">
      {/* Cached pages were rendered for the previous profile */}
      <ClearOfflinePages />
      <Link href="/" aria-label="Back" className="flex size-12 items-center justify-center rounded-full bg-white">
        <Icon name="back" className="size-5" />
      </Link>
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-8 py-8 lg:gap-12">
        <h1 className="font-display text-5xl lg:text-7xl">Who&apos;s voting?</h1>
        <Suspense fallback={<p className="text-muted">Finding everyone…</p>}>
          <Profiles />
        </Suspense>
      </div>
    </main>
  );
}

async function Profiles() {
  const ctx = await requireFamily();
  // A kid's own device is only ever that kid
  if (ctx.kidDevice) {
    return (
      <div className="flex flex-col items-start gap-5">
        <div className="flex items-center gap-4">
          <Avatar member={ctx.me} className="size-24" label={false} />
          <p className="font-display text-3xl">This is {ctx.me.display_name}&apos;s device.</p>
        </div>
        <p className="max-w-md text-muted">To use a different profile here, sign out. Signing back in needs a new code from a parent.</p>
        <form action={signOut}>
          <SubmitButton variant="secondary" pendingText="Signing out…">
            Sign out this device
          </SubmitButton>
        </form>
      </div>
    );
  }
  return (
    <ProfilePicker
      me={ctx.me}
      kids={ctx.members.filter((m) => m.role === "child")}
      activeId={ctx.active.id}
      childHasPin={ctx.childHasPin}
    />
  );
}

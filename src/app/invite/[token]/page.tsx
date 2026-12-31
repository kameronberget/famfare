import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { buttonClass } from "@/components/ui";
import { getFamilyContext, getUser } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";
import { AcceptInviteForm } from "./accept-form";

export const metadata: Metadata = { title: "Join a family · Famfare" };

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <Suspense
      fallback={
        <AuthShell title="Join a family">
          <p className="text-muted">Checking your invite…</p>
        </AuthShell>
      }
    >
      <Invite params={params} />
    </Suspense>
  );
}

const PRIMARY = buttonClass("primary", "lg");
const SECONDARY = buttonClass("secondary", "lg");

async function Invite({ params }: Pick<PageProps<"/invite/[token]">, "params">) {
  const { token } = await params;
  const supabase = await createClient();
  const [{ data: previews }, user] = await Promise.all([
    supabase.rpc("get_invite_preview", { p_code: token }),
    getUser(),
  ]);
  const preview = previews?.[0];

  if (!preview?.is_valid) {
    return (
      <AuthShell
        title="This invite has expired"
        subtitle="Invite links work once and last 7 days. Ask for a new one."
      >
        <Link href="/" className={PRIMARY}>
          Go to Famfare
        </Link>
      </AuthShell>
    );
  }

  const title = `Join ${preview.family_name}`;
  const subtitle = preview.invited_by
    ? `${preview.invited_by} invited you to plan meals together on Famfare.`
    : "You've been invited to plan meals together on Famfare.";
  const next = `/invite/${token}`;

  if (!user) {
    return (
      <AuthShell title={title} subtitle={subtitle}>
        <div className="flex flex-col gap-3">
          <Link
            href={`/signup?next=${encodeURIComponent(next)}`}
            className={PRIMARY}
          >
            Create a parent account
          </Link>
          <Link
            href={`/login?next=${encodeURIComponent(next)}`}
            className={SECONDARY}
          >
            I already have an account
          </Link>
        </div>
      </AuthShell>
    );
  }

  const current = await getFamilyContext();
  if (current) {
    return (
      <AuthShell
        title={title}
        subtitle={`You're already in ${current.family.name}. Leave it from Family settings to join this one.`}
      >
        <Link href="/" className={PRIMARY}>
          Back to {current.family.name}
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={title} subtitle={subtitle}>
      <AcceptInviteForm
        token={token}
        familyName={preview.family_name}
        defaultDisplayName={user.displayName}
      />
    </AuthShell>
  );
}

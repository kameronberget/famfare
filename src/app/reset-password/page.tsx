import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { requireUser } from "@/lib/dal";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Set a new password · Famfare" };

// Where password-reset and invite emails land (signed in by the link)
export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <AuthShell title="Set a new password" subtitle="Choose a password you'll use to sign in to Famfare.">
      <Suspense>
        <Signed searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Signed({ searchParams }: Pick<PageProps<"/reset-password">, "searchParams">) {
  const [user, { welcome }] = await Promise.all([requireUser(), searchParams]);
  return (
    <>
      {welcome && <p className="rounded-2xl bg-pistachio px-4 py-3 text-sm font-medium">Welcome to Famfare! Pick a password to finish setting up.</p>}
      {user.email && <p className="text-sm text-muted">For {user.email}</p>}
      <PasswordForm />
    </>
  );
}

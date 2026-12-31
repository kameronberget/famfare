import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { getUser } from "@/lib/dal";
import { KidLoginForm } from "./kid-login-form";

export const metadata: Metadata = { title: "Kids sign in · Famfare" };

// Kids sign in here on their own device: scan the QR code a parent shows
// (it fills in the code) or type the code. Nothing happens until they tap the
// button, so link previews can't use up a code.
export default function KidLoginPage({ searchParams }: PageProps<"/kid-login">) {
  return (
    <AuthShell title="Hi there!" subtitle="Ask a parent to show you a code in Family settings, then scan it or type it here.">
      <Suspense>
        <KidLogin searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function KidLogin({ searchParams }: Pick<PageProps<"/kid-login">, "searchParams">) {
  const [{ code, t, ended }, user] = await Promise.all([searchParams, getUser()]);
  return (
    <>
      {ended && (
        <p className="rounded-2xl bg-blush px-4 py-3 text-sm font-medium">
          This device was signed out. Ask a parent for a new code.
        </p>
      )}
      <KidLoginForm
        code={typeof code === "string" ? code : ""}
        token={typeof t === "string" ? t : ""}
        // Warn before replacing a parent's session on this device
        replacing={user && !user.kidMemberId ? (user.email ?? "a parent") : null}
      />
    </>
  );
}

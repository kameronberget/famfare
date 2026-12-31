import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { getFamilyContext, requireUser } from "@/lib/dal";
import { signOut } from "../(auth)/actions";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up your family · Famfare" };

export default function OnboardingPage() {
  return (
    <AuthShell
      title="Set up your family"
      subtitle="Next you'll add your kids and invite your co-parent."
    >
      <Suspense>
        <Onboarding />
      </Suspense>
    </AuthShell>
  );
}

async function Onboarding() {
  const user = await requireUser();
  if (await getFamilyContext()) redirect("/");
  // Kid devices never set up families; this one was signed out
  if (user.kidMemberId) redirect("/kid-login?ended=1");

  return (
    <>
      <OnboardingForm defaultDisplayName={user.displayName} />
      <form action={signOut} className="text-center text-sm text-muted">
        {user.email ? `Signed in as ${user.email}. ` : ""}
        <button type="submit" className="font-semibold text-table">
          Sign out
        </button>
      </form>
    </>
  );
}

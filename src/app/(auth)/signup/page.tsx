import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create account · Famfare" };

export default function SignupPage() {
  return (
    <AuthShell
      title="Create your parent account"
      subtitle="You'll set up your family next. Kids get profiles, not accounts."
    >
      <Suspense>
        <SignupForm />
      </Suspense>
    </AuthShell>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { ClearOfflinePages } from "@/components/pwa/service-worker";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in · Famfare" };

export default function LoginPage() {
  return (
    <AuthShell title="Welcome back" subtitle="Parents sign in here. Kids pick their profile after.">
      <Suspense>
        <LoginForm />
      </Suspense>
      <p className="text-center text-sm">
        A kid with a code from a parent?{" "}
        <Link href="/kid-login" className="font-bold text-table underline">
          Sign in here
        </Link>
      </p>
      <ClearOfflinePages />
    </AuthShell>
  );
}

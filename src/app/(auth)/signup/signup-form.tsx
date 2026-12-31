"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { signUp } from "../actions";
import { Field, FormMessage, SubmitButton } from "@/components/form";

export function SignupForm() {
  const [state, action] = useActionState(signUp, undefined);
  const next = useSearchParams().get("next") ?? "/";

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <Field
        label="Your name"
        name="displayName"
        autoComplete="given-name"
        placeholder="Mom, Dad, Sam…"
        required
      />
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
        hint="At least 8 characters"
      />
      <FormMessage state={state} />
      <SubmitButton pendingText="Creating account…">Create account</SubmitButton>
      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link
          href={next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`}
          className="font-semibold text-table"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}

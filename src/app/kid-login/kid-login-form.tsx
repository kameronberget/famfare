"use client";

import { useActionState } from "react";
import { FormMessage, INPUT_CLASS, SubmitButton } from "@/components/form";
import { kidSignIn } from "./actions";

// token: from a scanned QR code, so there's nothing to type
export function KidLoginForm({ code, token, replacing }: { code: string; token: string; replacing: string | null }) {
  const [state, action] = useActionState(kidSignIn, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {token ? (
        <>
          <input type="hidden" name="token" value={token} />
          <p className="rounded-2xl bg-pistachio px-4 py-3 font-semibold">Your sign-in link is ready. Tap below to start!</p>
        </>
      ) : (
        <label className="flex flex-col gap-2 text-sm font-semibold">
          Your code
          <input
            name="code"
            defaultValue={code}
            required
            autoFocus={!code}
            autoCapitalize="characters"
            autoComplete="one-time-code"
            spellCheck={false}
            placeholder="ABCD-2345"
            maxLength={12}
            className={`${INPUT_CLASS} text-center font-display text-3xl tracking-[0.2em] uppercase`}
          />
        </label>
      )}
      {replacing && (
        <p className="rounded-2xl bg-sun-soft px-4 py-3 text-sm">
          This device is signed in as {replacing}. Signing in with a kid code signs them out here.
        </p>
      )}
      <FormMessage state={state} />
      <SubmitButton size="lg" pendingText="Signing in…">
        Let&apos;s go!
      </SubmitButton>
    </form>
  );
}

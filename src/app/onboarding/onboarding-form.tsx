"use client";

import { useActionState } from "react";
import { createFamily } from "./actions";
import { Field, FormMessage, SubmitButton } from "@/components/form";

export function OnboardingForm({ defaultDisplayName }: { defaultDisplayName?: string }) {
  const [state, action] = useActionState(createFamily, undefined);

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field
        label="Family name"
        name="familyName"
        placeholder="The Bergets"
        maxLength={80}
        required
      />
      <Field
        label="Your name"
        name="displayName"
        defaultValue={defaultDisplayName}
        maxLength={40}
        required
        hint="Shown to your family on ballots"
      />
      <FormMessage state={state} />
      <SubmitButton pendingText="Setting up…">Create family</SubmitButton>
    </form>
  );
}

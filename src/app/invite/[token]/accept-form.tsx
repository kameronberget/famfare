"use client";

import { useActionState } from "react";
import { acceptInvite } from "./actions";
import { Field, FormMessage, SubmitButton } from "@/components/form";

export function AcceptInviteForm({
  token,
  familyName,
  defaultDisplayName,
}: {
  token: string;
  familyName: string;
  defaultDisplayName?: string;
}) {
  const [state, action] = useActionState(acceptInvite, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <Field
        label="Your name"
        name="displayName"
        defaultValue={defaultDisplayName}
        maxLength={40}
        required
        hint="Shown to your family on ballots"
      />
      <FormMessage state={state} />
      <SubmitButton pendingText="Joining…">Join {familyName}</SubmitButton>
    </form>
  );
}

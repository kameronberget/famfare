"use client";

import { useActionState } from "react";
import { FormMessage, INPUT_CLASS, SubmitButton } from "@/components/form";
import { importRecipe } from "./recipes/import/actions";

// "Found something good?" Paste a link and it goes straight into the library
export function HomeImportCard() {
  const [state, action] = useActionState(importRecipe, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="mode" value="url" />
      <div className="flex gap-2">
        <input
          name="url"
          type="url"
          inputMode="url"
          required
          placeholder="Paste a recipe link"
          aria-label="Recipe link"
          className={`${INPUT_CLASS} min-w-0 flex-1`}
        />
        <SubmitButton pendingText="Reading…" className="shrink-0">
          Add
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

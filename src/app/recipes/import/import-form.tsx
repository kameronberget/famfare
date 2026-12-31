"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/art";
import { FormMessage, INPUT_CLASS, TEXTAREA_CLASS } from "@/components/form";
import { buttonClass } from "@/components/ui";
import { importRecipe } from "./actions";

type Mode = "url" | "photo" | "text";

function ImportButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClass("primary", "lg")}>
      {pending ? "Reading the recipe…" : label}
    </button>
  );
}

export function ImportForm({
  initialUrl,
  initialText,
  smartImportsLeft,
  smartImportsEnabled,
}: {
  initialUrl: string;
  initialText: string;
  // null = unlimited
  smartImportsLeft: number | null;
  smartImportsEnabled: boolean;
}) {
  const [state, action] = useActionState(importRecipe, undefined);
  const [mode, setMode] = useState<Mode>(initialText && !initialUrl ? "text" : "url");
  const [preview, setPreview] = useState<string | null>(null);

  const tab = (value: Mode, label: string) => (
    <button
      type="button"
      onClick={() => setMode(value)}
      aria-pressed={mode === value}
      className={`flex-1 rounded-full py-2.5 text-sm font-bold transition ${mode === value ? "bg-ink text-white" : "text-ink"}`}
    >
      {label}
    </button>
  );

  const smartNote = !smartImportsEnabled
    ? "Reading photos and pasted text isn't set up on this server yet."
    : smartImportsLeft === null
      ? null
      : `${smartImportsLeft} smart import${smartImportsLeft === 1 ? "" : "s"} left this month.`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex gap-1 rounded-full bg-white/70 p-1" role="group" aria-label="Import from">
        {tab("url", "Link")}
        {tab("photo", "Photo")}
        {tab("text", "Paste text")}
      </div>

      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="mode" value={mode} />

        {mode === "url" && (
          <>
            <input
              name="url"
              type="url"
              inputMode="url"
              defaultValue={initialUrl}
              placeholder="Paste a recipe link"
              aria-label="Recipe link"
              required
              className={INPUT_CLASS}
            />
            <p className="text-sm text-ink/70">Works with most recipe websites.</p>
          </>
        )}

        {mode === "photo" && (
          <label className="flex cursor-pointer flex-col items-center gap-3 rounded-[1.75rem] border-2 border-dashed border-ink/20 bg-white/60 p-6 text-center">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file
              <img src={preview} alt="Selected recipe photo" className="max-h-72 w-full rounded-2xl object-contain" />
            ) : (
              <>
                <span className="flex size-14 items-center justify-center rounded-full bg-ink text-white">
                  <Icon name="camera" className="size-6" />
                </span>
                <span className="font-bold">Snap or upload a recipe card</span>
                <span className="text-sm text-ink/70">A cookbook page or a handwritten card works too.</span>
              </>
            )}
            <input
              name="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              required
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                setPreview(file ? URL.createObjectURL(file) : null);
              }}
            />
          </label>
        )}

        {mode === "text" && (
          <textarea
            name="text"
            rows={10}
            defaultValue={initialText}
            aria-label="Recipe text"
            placeholder="Paste a recipe from a message, a social post or a document: ingredients and steps."
            required
            className={TEXTAREA_CLASS}
          />
        )}

        {mode !== "url" && smartNote && <p className="text-sm text-ink/70">{smartNote}</p>}
        <FormMessage state={state} />
        <ImportButton label="Read the recipe" />
      </form>
    </div>
  );
}

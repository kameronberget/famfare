"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import type { ListItem } from "@/lib/data/lists";
import { displayName, formatAmount } from "@/lib/shopping";
import { FormMessage, INPUT_CLASS as BASE_INPUT, SubmitButton } from "@/components/form";
import { buttonClass } from "@/components/ui";
import { addItem, addPantryItem, orderOnInstacart } from "./actions";

const INPUT_CLASS = `${BASE_INPUT} min-w-0 flex-1`;

export function AddItemForm({ listId }: { listId: string }) {
  const [state, action] = useActionState(addItem, undefined);
  return (
    <form key={state?.message} action={action} className="flex flex-col gap-2">
      <input type="hidden" name="listId" value={listId} />
      <div className="flex gap-2">
        <input name="item" placeholder="Add an item, e.g. 2 lb apples" aria-label="Add an item" className={INPUT_CLASS} required />
        <SubmitButton variant="secondary" pendingText="Adding…">
          Add
        </SubmitButton>
      </div>
      <FormMessage state={state?.error ? state : undefined} />
    </form>
  );
}

export function OrderPanel({
  listId,
  items,
  instacartEnabled,
  lastUrl,
}: {
  listId: string;
  items: ListItem[];
  instacartEnabled: boolean;
  lastUrl: string | null;
}) {
  const [state, action] = useActionState(orderOnInstacart, undefined);
  const [copied, setCopied] = useState(false);
  const url = state?.url ?? lastUrl;

  // Open Instacart as soon as a fresh link comes back
  useEffect(() => {
    if (state?.url) window.open(state.url, "_blank", "noopener");
  }, [state?.url]);

  async function copyList() {
    const toBuy = items.filter((i) => !i.already_have);
    const byCategory = new Map<string, string[]>();
    for (const item of toBuy) {
      const lines = byCategory.get(item.category ?? "Other") ?? [];
      lines.push(`- ${[formatAmount(item.quantity, item.unit), displayName(item.display_name, item.quantity, item.unit)].filter(Boolean).join(" ")}`);
      byCategory.set(item.category ?? "Other", lines);
    }
    const text = [...byCategory.entries()].map(([category, lines]) => `${category}\n${lines.join("\n")}`).join("\n\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section className="flex flex-col gap-4 rounded-[2rem] bg-pistachio p-6 lg:p-7">
      <div>
        <h2 className="font-display text-3xl leading-tight">Where should we shop?</h2>
        <p className="font-semibold">Send the list, then check out with your store.</p>
      </div>
      {instacartEnabled ? (
        <form action={action} className="flex flex-col gap-2">
          <input type="hidden" name="listId" value={listId} />
          <SubmitButton size="lg" pendingText="Building your Instacart list…">
            {url ? "Send the latest list to Instacart" : "Order on Instacart"}
          </SubmitButton>
          {url && (
            <a href={url} target="_blank" rel="noopener noreferrer" className="text-center font-bold text-table">
              Open your Instacart list ↗
            </a>
          )}
          <p className="text-sm text-ink/70">
            You&apos;ll pick a store and check out on Instacart. Items marked &ldquo;Have it&rdquo; are left off.
          </p>
          <FormMessage state={state?.error ? state : undefined} />
        </form>
      ) : (
        <p className="rounded-2xl bg-white/70 p-4 text-sm">
          Copy the list into any grocery app, or{" "}
          <Link href="/family" className="font-bold text-table underline">
            choose your stores
          </Link>{" "}
          in Family settings.
        </p>
      )}
      <button
        type="button"
        onClick={copyList}
        className={buttonClass("secondary")}
      >
        {copied ? "Copied!" : "Copy the list"}
      </button>
    </section>
  );
}

export function AddPantryItemForm({ kind }: { kind: "staple" | "always_have" }) {
  const [state, action] = useActionState(addPantryItem, undefined);
  return (
    <form key={state?.message} action={action} className="flex flex-col gap-2">
      <input type="hidden" name="kind" value={kind} />
      <div className="flex gap-2">
        <input
          name="item"
          placeholder={kind === "staple" ? "e.g. 1 gallon milk" : "e.g. olive oil"}
          aria-label={kind === "staple" ? "Add a staple" : "Add something you always have"}
          className={INPUT_CLASS}
          required
        />
        <SubmitButton variant="secondary" pendingText="Adding…">
          Add
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

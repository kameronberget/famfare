"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ListItem } from "@/lib/data/lists";
import { displayName, formatAmount } from "@/lib/shopping";
import { removeItem, setAlreadyHave } from "./actions";

type Change = { id: string; is_checked?: boolean; already_have?: boolean; removed?: boolean };

export function ListItems({
  items,
  recipeTitles,
  canEdit,
}: {
  items: ListItem[];
  recipeTitles: Record<string, string>;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  // Check-offs go through an endpoint the service worker can queue offline, so
  // the server may reflect them later. A tick shows until the server's value
  // changes from what it was when tapped (our tick landed, or someone else's did).
  const [ticks, setTicks] = useState<Record<string, { checked: boolean; serverWas: boolean }>>({});

  async function tick(item: ListItem, checked: boolean) {
    // Compare against the server's value, not the (possibly overridden) one on screen
    const serverWas = items.find((i) => i.id === item.id)?.is_checked ?? item.is_checked;
    setTicks((current) => ({ ...current, [item.id]: { checked, serverWas } }));
    try {
      const response = await fetch(`/api/list-items/${item.id}/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checked }),
      });
      if (response.status === 200) router.refresh();
      // 202: queued offline by the service worker; it syncs when back online
      else if (response.status !== 202) throw new Error(String(response.status));
    } catch {
      // No service worker to queue it: undo so the screen matches the server
      setTicks((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
    }
  }

  const [optimistic, apply] = useOptimistic(items, (current, change: Change) =>
    change.removed
      ? current.filter((i) => i.id !== change.id)
      : current.map((i) => (i.id === change.id ? { ...i, ...change } : i)),
  );

  const run = (change: Change, action: () => Promise<void>) =>
    startTransition(async () => {
      apply(change);
      await action();
    });

  const shown = optimistic.map((i) => {
    const t = ticks[i.id];
    return t && t.serverWas === i.is_checked ? { ...i, is_checked: t.checked } : i;
  });
  const toBuy = shown.filter((i) => !i.already_have);
  const have = shown.filter((i) => i.already_have);
  const categories = [...new Set(toBuy.map((i) => i.category ?? "Other"))].sort();

  const row = (item: ListItem) => {
    const amount = formatAmount(item.quantity, item.unit);
    const forRecipes = item.source_recipe_ids.map((id) => recipeTitles[id]).filter(Boolean);
    const sub = item.already_have
      ? "Have it"
      : [forRecipes.join(", "), item.notes, item.added_by_member_id && forRecipes.length === 0 ? "Added by hand" : null]
          .filter(Boolean)
          .join(" · ");
    return (
      <li key={item.id} className="flex items-center gap-3 py-3">
        <input
          type="checkbox"
          checked={item.is_checked}
          disabled={item.already_have}
          onChange={(e) => tick(item, e.target.checked)}
          aria-label={`Got ${item.display_name}`}
          className="size-6 shrink-0 cursor-pointer rounded-md accent-[var(--color-table)] disabled:opacity-40"
        />
        <span className={`flex min-w-0 flex-1 flex-col ${item.is_checked || item.already_have ? "opacity-55" : ""}`}>
          <span className={`font-semibold first-letter:uppercase ${item.is_checked || item.already_have ? "line-through" : ""}`}>
            {displayName(item.display_name, item.quantity, item.unit)}
          </span>
          {sub && <span className="truncate text-sm text-muted">{sub}</span>}
        </span>
        {amount && <span className="shrink-0 font-bold tabular-nums">{amount}</span>}
        {canEdit && (
          <span className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() =>
                run({ id: item.id, already_have: !item.already_have }, () => setAlreadyHave(item.id, !item.already_have))
              }
              className="rounded-full bg-field px-3 py-1 text-xs font-bold hover:bg-mint"
            >
              {item.already_have ? "Need it" : "Have it"}
            </button>
            {item.added_by_member_id && (
              <button
                type="button"
                onClick={() => run({ id: item.id, removed: true }, () => removeItem(item.id))}
                aria-label={`Remove ${item.display_name}`}
                className="px-1.5 text-muted hover:text-[#9b1c35]"
              >
                ✕
              </button>
            )}
          </span>
        )}
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="columns-1 gap-5 md:columns-2 [&>section]:mb-5 [&>section]:break-inside-avoid">
        {categories.map((category) => (
          <section key={category} className="rounded-[1.75rem] bg-white px-5 py-3">
            <h2 className="pt-2 font-display text-xl">{category}</h2>
            <ul className="divide-y divide-ink/10">{toBuy.filter((i) => (i.category ?? "Other") === category).map(row)}</ul>
          </section>
        ))}
      </div>
      {toBuy.length === 0 && <p className="py-8 text-center text-lg text-muted">Nothing left to buy. 🎉</p>}
      {have.length > 0 && (
        <details className="rounded-[1.75rem] bg-white/60 px-5 py-3">
          <summary className="cursor-pointer py-1 font-bold">Already have at home ({have.length})</summary>
          <ul className="divide-y divide-ink/10">{have.map(row)}</ul>
        </details>
      )}
    </div>
  );
}

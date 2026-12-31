"use client";

import { useOptimistic, useTransition } from "react";
import Link from "next/link";
import { ProductArt } from "@/components/art/products";
import { PRODUCT_COLORS, productKind, restockLabel, restockState } from "@/lib/stuff";
import type { HouseholdItem } from "@/lib/data/stuff";
import { setNeeded } from "./actions";

// A product card: picture, what it is, and the one-tap "We're out" button
export function StuffCard({
  item,
  href,
  desktopHref,
  selected,
  now,
  hasList,
}: {
  item: HouseholdItem;
  href: string;
  desktopHref: string;
  selected: boolean;
  now: string;
  // An open shopping list exists, so "we're out" items are on it right away
  hasList: boolean;
}) {
  const [, startTransition] = useTransition();
  const [needed, setOptimisticNeeded] = useOptimistic(Boolean(item.needed_at));
  const state = restockState({ ...item, needed_at: needed ? (item.needed_at ?? now) : null }, new Date(now));
  const status = restockLabel(state, new Date(now));
  const onList = state.kind === "needed" || state.kind === "due";
  const kind = productKind(item);

  const subtitle = [item.size, state.kind === "due" ? status : item.where_to_buy].filter(Boolean).join(" · ");
  const picture = (
    <span className={`flex aspect-[16/10] items-center justify-center overflow-hidden rounded-[1.25rem] ${PRODUCT_COLORS[kind]}`}>
      {item.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed or catalog URL
        <img src={item.photoUrl} alt="" className="size-full object-cover" />
      ) : (
        <ProductArt kind={kind} className="size-24 lg:size-28" />
      )}
    </span>
  );
  const text = (
    <span className="flex flex-col gap-0.5 px-1 pt-3">
      <span className="truncate font-display text-lg leading-tight lg:text-xl">{item.name}</span>
      <span className="truncate text-sm text-muted">{subtitle || " "}</span>
    </span>
  );

  return (
    <div
      className={`flex h-full flex-col gap-3 rounded-[1.75rem] bg-white p-3 transition lg:p-3.5 ${
        selected ? "ring-[3px] ring-table" : ""
      }`}
    >
      <Link href={href} className="lg:hidden">
        {picture}
        {text}
      </Link>
      <Link href={desktopHref} scroll={false} className="hidden lg:block">
        {picture}
        {text}
      </Link>
      <button
        type="button"
        onClick={() =>
          startTransition(async () => {
            setOptimisticNeeded(!needed);
            await setNeeded(item.id, !needed);
          })
        }
        aria-pressed={needed}
        className={`mt-auto rounded-full py-3 text-sm font-bold transition active:scale-[0.98] ${
          onList ? "bg-sun" : "bg-field hover:bg-mint"
        }`}
      >
        {needed ? (hasList ? "On the list · undo" : "Saved for the next list · undo") : state.kind === "due" ? "On the next list" : "We're out"}
      </button>
    </div>
  );
}

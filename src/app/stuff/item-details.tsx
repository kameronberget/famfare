import Link from "next/link";
import { ProductArt } from "@/components/art/products";
import { SubmitButton } from "@/components/form";
import { buttonClass } from "@/components/ui";
import type { HouseholdItem } from "@/lib/data/stuff";
import { PRODUCT_COLORS, cadenceLabel, productKind, restockLabel, restockState } from "@/lib/stuff";
import { archiveHouseholdItem, markBought } from "./actions";

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// The detail view: the facts someone needs to buy exactly the right one
export function ItemDetails({
  item,
  isParent,
  now,
  neededBy,
  hasList = true,
  showPicture = false,
}: {
  item: HouseholdItem;
  isParent: boolean;
  now: Date;
  // Who said "we're out"
  neededBy?: string;
  // An open shopping list exists, so "we're out" items are on it right away
  hasList?: boolean;
  showPicture?: boolean;
}) {
  const state = restockState(item, now);
  const status = restockLabel(state, now);
  const kind = productKind(item);
  const rows: [string, string | null][] = [
    ["Brand", item.brand],
    ["Size", item.size],
    ["Which one", item.specs_note],
    ["Where we buy it", item.where_to_buy],
    ["Restock", cadenceLabel(item.reorder_cadence_days)],
    ["Last bought", item.last_purchased_at ? shortDate(item.last_purchased_at) : null],
    ["Barcode", item.upc],
  ];

  return (
    <div className="flex flex-col gap-5">
      {showPicture && (
        <span className={`flex aspect-[16/10] items-center justify-center overflow-hidden rounded-[1.5rem] ${PRODUCT_COLORS[kind]}`}>
          {item.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed or catalog URL
            <img src={item.photoUrl} alt="" className="size-full object-cover" />
          ) : (
            <ProductArt kind={kind} className="size-32" />
          )}
        </span>
      )}
      <h2 className="font-display text-3xl leading-tight">{item.name}</h2>
      <dl className="divide-y divide-ink/10 border-t border-ink/10">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 py-3">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-bold">{value}</dd>
            </div>
          ))}
      </dl>
      {(state.kind === "needed" || state.kind === "due") && (
        <p className="rounded-2xl bg-sun-soft px-5 py-4">
          {state.kind === "needed"
            ? hasList
              ? `${neededBy ?? "Someone"} said we're out, so it's on your shopping list.`
              : `${neededBy ?? "Someone"} said we're out. It goes on the shopping list as soon as you make one.`
            : `${status}, so it goes on your next shopping list.`}
        </p>
      )}
      {isParent && (
        <div className="flex flex-wrap gap-2">
          <Link href={`/stuff/${item.id}/edit`} className={buttonClass("primary")}>
            Edit
          </Link>
          <form action={markBought}>
            <input type="hidden" name="id" value={item.id} />
            <SubmitButton variant="secondary" pendingText="Saving…">
              We bought it
            </SubmitButton>
          </form>
          <form action={archiveHouseholdItem}>
            <input type="hidden" name="id" value={item.id} />
            <SubmitButton variant="ghost" pendingText="Removing…">
              Remove
            </SubmitButton>
          </form>
        </div>
      )}
    </div>
  );
}

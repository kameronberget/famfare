import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { requireParentMode } from "@/lib/dal";
import { getPantry, type PantryRow } from "@/lib/data/lists";
import { displayName, formatAmount } from "@/lib/shopping";
import { removePantryItem } from "../actions";
import { AddPantryItemForm } from "../list-forms";

export const metadata: Metadata = { title: "Pantry · Famfare" };

export default function PantryPage() {
  return (
    <AppPage fallback="Loading your pantry…">
      <Pantry />
    </AppPage>
  );
}

function PantryList({ items }: { items: PantryRow[] }) {
  if (items.length === 0) return <p className="text-sm text-muted">Nothing here yet.</p>;
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-1 rounded-full bg-field py-1.5 pr-1 pl-4 text-sm font-semibold">
          <span className="first-letter:uppercase">
            {[formatAmount(item.quantity, item.unit), displayName(item.display_name, item.quantity, item.unit)].filter(Boolean).join(" ")}
          </span>
          <form action={removePantryItem}>
            <input type="hidden" name="id" value={item.id} />
            <button type="submit" aria-label={`Remove ${item.display_name}`} className="rounded-full px-2 text-muted hover:text-red-600">
              ✕
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}

async function Pantry() {
  const ctx = await requireParentMode();
  const pantry = await getPantry(ctx.family.id);

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader
        back={{ href: "/list", label: "Shopping list" }}
        title="Pantry memory"
        subtitle="Used every time a list is built. Changes apply the next time you build or rebuild one."
      />
      <section className="flex flex-col gap-4 rounded-[1.75rem] bg-white p-6">
        <div>
          <h2 className="font-display text-2xl">Staples</h2>
          <p className="text-sm text-muted">Added to every list, like milk, eggs and bread.</p>
        </div>
        <PantryList items={pantry.filter((p) => p.kind === "staple")} />
        <AddPantryItemForm kind="staple" />
      </section>

      <section className="flex flex-col gap-4 rounded-[1.75rem] bg-white p-6">
        <div>
          <h2 className="font-display text-2xl">Always have</h2>
          <p className="text-sm text-muted">
            Marked &ldquo;already have&rdquo; when a recipe needs them, like salt or olive oil. They stay off your order.
          </p>
        </div>
        <PantryList items={pantry.filter((p) => p.kind === "always_have")} />
        <AddPantryItemForm kind="always_have" />
      </section>
    </>
  );
}

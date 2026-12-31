import Link from "next/link";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { Icon } from "@/components/art";
import { ProductArt } from "@/components/art/products";
import { LiveRefresh } from "@/components/live-refresh";
import { buttonClass, Card } from "@/components/ui";
import { requireFamily } from "@/lib/dal";
import { hasOpenList } from "@/lib/data/lists";
import { listHouseholdItems } from "@/lib/data/stuff";
import { restockState } from "@/lib/stuff";
import { ItemDetails } from "./item-details";
import { ScanButton } from "./scan-button";
import { StuffCard } from "./stuff-card";

export const metadata: Metadata = { title: "Our Stuff · Famfare" };

export default function StuffPage({ searchParams }: PageProps<"/stuff">) {
  return (
    <AppPage fallback="Opening the drawer…">
      <Stuff searchParams={searchParams} />
    </AppPage>
  );
}

async function Stuff({ searchParams }: Pick<PageProps<"/stuff">, "searchParams">) {
  const ctx = await requireFamily();
  const isParent = ctx.active.role === "parent";
  const { item: itemParam } = await searchParams;
  const [items, hasList] = await Promise.all([listHouseholdItems(ctx.family.id), hasOpenList(ctx.family.id)]);
  const now = new Date();

  // Needed and due first, so they're easy to spot
  const rank = (i: (typeof items)[number]) => ({ needed: 0, due: 1, later: 2, none: 3 })[restockState(i, now).kind];
  const sorted = [...items].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const selected = sorted.find((i) => i.id === itemParam) ?? sorted[0];

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <LiveRefresh familyId={ctx.family.id} tables={["household_items"]} />
      <PageHeader
        title="Our Stuff"
        subtitle="The exact ones we buy, so nobody has to guess."
        actions={
          isParent && (
            <>
              <ScanButton />
              <Link href="/stuff/new" className={buttonClass("primary")}>
                <Icon name="plus" className="size-5" />
                Add an item
              </Link>
            </>
          )
        }
      />

      {items.length === 0 ? (
        <Card className="flex flex-col items-center gap-5 py-12 text-center">
          <div className="flex gap-2">
            <ProductArt kind="bottle" className="size-20" />
            <ProductArt kind="filter" className="size-20" />
            <ProductArt kind="tube" className="size-20" />
          </div>
          <p className="max-w-md text-lg text-muted">
            {isParent
              ? "Save the things you always rebuy: the right furnace filter, the shampoo everyone likes, the motor oil. Then anyone can say “we're out”."
              : "Nothing here yet. Ask a parent to add the things your family always buys."}
          </p>
          {isParent && (
            <Link href="/stuff/new?start=scan" className={buttonClass("primary", "lg")}>
              Scan your first item
            </Link>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem] xl:grid-cols-[1fr_24rem]">
          <ul className="grid grid-cols-2 gap-3 lg:gap-4">
            {sorted.map((item) => (
              <li key={item.id}>
                <StuffCard
                  item={item}
                  href={`/stuff/${item.id}`}
                  desktopHref={`/stuff?item=${item.id}`}
                  selected={item.id === selected?.id}
                  now={now.toISOString()}
                  hasList={hasList}
                />
              </li>
            ))}
          </ul>
          {selected && (
            <aside className="sticky top-8 hidden h-fit rounded-[1.75rem] bg-white p-7 lg:block">
              <ItemDetails
                item={selected}
                isParent={isParent}
                now={now}
                neededBy={ctx.members.find((m) => m.id === selected.needed_by_member_id)?.display_name}
                hasList={hasList}
              />
            </aside>
          )}
        </div>
      )}
    </>
  );
}

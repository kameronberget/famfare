import Link from "next/link";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { Dish } from "@/components/art";
import { buttonClass, Card, chipClass } from "@/components/ui";
import { LiveRefresh } from "@/components/live-refresh";
import { SubmitButton } from "@/components/form";
import { requireFamily } from "@/lib/dal";
import { getLatestInstacartRun, getListForWeek, getListItems } from "@/lib/data/lists";
import { getUpcomingWeeks } from "@/lib/data/weeks";
import { chosenGrocers } from "@/lib/grocers/registry";
import { BROWSER_GROCERS, isBrowserGrocerKey, storefrontUrl } from "@/lib/grocers/stores";
import { createClient } from "@/lib/supabase/server";
import { familyWeeks, formatWeek } from "@/lib/weeks";
import { buildList } from "./actions";
import { GrocerPanel, type GrocerRunView } from "./grocer-panel";
import { AddItemForm, OrderPanel } from "./list-forms";
import { ListItems } from "./list-items";
import { WaitingStuff } from "./waiting-stuff";

export const metadata: Metadata = { title: "Shopping list · Famfare" };

// Filling a store cart runs in the background after the request (see fillGrocerCart)
export const maxDuration = 300;

export default function ListPage({ searchParams }: PageProps<"/list">) {
  return (
    <AppPage fallback="Loading the list…">
      <ShoppingList searchParams={searchParams} />
    </AppPage>
  );
}

async function ShoppingList({ searchParams }: Pick<PageProps<"/list">, "searchParams">) {
  const ctx = await requireFamily();
  const isParent = ctx.active.role === "parent";
  const { thisWeek } = familyWeeks(ctx.family);
  const { week: weekParam } = await searchParams;

  const planned = (await getUpcomingWeeks(ctx.family.id, thisWeek)).filter(
    (w) => w.status === "planned" || w.status === "locked",
  );
  // Default to the furthest-out planned week: that's the one being shopped for
  const week = planned.find((w) => w.week_start === weekParam) ?? planned.at(-1);

  if (!week) {
    return (
      <>
        <FamilyChrome ctx={ctx} />
        <PageHeader title="Shopping list" />
        <Card className="flex flex-col items-center gap-5 py-12 text-center">
          <Dish kind="bowl" className="size-28" />
          <p className="max-w-md text-lg text-muted">The list builds itself from the week&apos;s meal plan. Plan a week first.</p>
          {isParent && (
            <Link href="/plan" className={buttonClass("primary", "lg")}>
              Plan the week
            </Link>
          )}
        </Card>
        <WaitingStuff ctx={ctx} />
      </>
    );
  }

  const list = await getListForWeek(ctx.family.id, week.id);
  const items = list ? await getListItems(list.id) : [];
  const recipeIds = [...new Set(items.flatMap((i) => i.source_recipe_ids))];
  const supabase = await createClient();
  // Only the stores the family picked in Family settings
  const { data: familySettings } = await supabase.from("families").select("settings").eq("id", ctx.family.id).single();
  const stores = chosenGrocers(familySettings?.settings);
  // Stores Famfare fills a cart at, among the family's picks
  const cartStores = list && isParent ? stores.filter(isBrowserGrocerKey).map((key) => BROWSER_GROCERS[key]) : [];
  const [{ data: recipes }, lastRun, { data: connections }] = await Promise.all([
    recipeIds.length
      ? supabase.from("recipes").select("id, title").in("id", recipeIds)
      : Promise.resolve({ data: [] as { id: string; title: string }[] }),
    list && isParent ? getLatestInstacartRun(list.id) : Promise.resolve(null),
    cartStores.length > 0
      ? supabase
          .from("grocer_connections")
          .select("id, provider, status")
          .eq("family_id", ctx.family.id)
          .in("provider", cartStores.map((s) => s.key))
      : Promise.resolve({ data: [] as { id: string; provider: string; status: string }[] }),
  ]);
  // Each store's connection and its latest run for this list
  const cartPanels = await Promise.all(
    cartStores.map(async (store) => {
      const connection = (connections ?? []).find((c) => c.provider === store.key) ?? null;
      const { data: run } =
        list && connection
          ? await supabase
              .from("grocery_order_runs")
              .select("id, status, items_total, live_view_url, error_message, item_results")
              .eq("shopping_list_id", list.id)
              .eq("grocer_connection_id", connection.id)
              .order("queued_at", { ascending: false })
              .limit(1)
              .maybeSingle()
          : { data: null };
      return { store, connection, run };
    }),
  );
  const recipeTitles = Object.fromEntries((recipes ?? []).map((r) => [r.id, r.title]));
  const toBuy = items.filter((i) => !i.already_have);
  const got = toBuy.filter((i) => i.is_checked).length;

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <LiveRefresh familyId={ctx.family.id} tables={["shopping_lists"]} />

      <PageHeader
        title="Shopping list"
        subtitle={
          list
            ? `${toBuy.length - got} of ${toBuy.length} items left to get · ${formatWeek(week.week_start)}`
            : formatWeek(week.week_start)
        }
        actions={
          <>
            {planned.length > 1 &&
              planned.map((w) => (
                <Link key={w.id} href={`/list?week=${w.week_start}`} className={chipClass(w.id === week.id)}>
                  {w.week_start === thisWeek ? "This week" : formatWeek(w.week_start)}
                </Link>
              ))}
            {isParent && (
              <Link href="/list/pantry" className={buttonClass("secondary", "sm")}>
                Pantry
              </Link>
            )}
          </>
        }
      />

      {!list ? (
        <Card className="flex flex-col items-center gap-5 py-12 text-center">
          <Dish kind="bowl" className="size-28" />
          <p className="max-w-md text-lg text-muted">
            {isParent
              ? "Turn the week's plan into one list, with amounts combined and grouped by aisle."
              : "No list yet. A parent will make it from the plan."}
          </p>
          {isParent && (
            <form action={buildList}>
              <input type="hidden" name="weekId" value={week.id} />
              <SubmitButton size="lg" pendingText="Building…">
                Build the shopping list
              </SubmitButton>
            </form>
          )}
        </Card>
      ) : null}
      {!list && <WaitingStuff ctx={ctx} />}
      {!list ? null : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex min-w-0 flex-col gap-5">
            {isParent && <AddItemForm listId={list.id} />}
            <ListItems items={items} recipeTitles={recipeTitles} canEdit={isParent} />
          </div>
          {isParent && (
            <div className="flex flex-col gap-4 lg:sticky lg:top-8">
              <OrderPanel
                listId={list.id}
                items={items}
                instacartEnabled={stores.includes("instacart")}
                lastUrl={lastRun?.instacart_list_url ?? null}
              />
              {cartPanels.map(({ store, connection, run }) => (
                <GrocerPanel
                  key={store.key}
                  grocer={{ key: store.key, name: store.name, storefrontUrl: storefrontUrl(store) }}
                  listId={list.id}
                  connection={connection?.status === "connected" ? "connected" : connection?.status === "needs_reauth" ? "needs_reauth" : "none"}
                  toBuy={toBuy.filter((i) => !i.is_checked).length}
                  run={
                    run
                      ? {
                          id: run.id,
                          status: run.status,
                          itemsTotal: run.items_total,
                          liveViewUrl: run.live_view_url,
                          error: run.error_message,
                          // Runs saved before picks existed lack options and pending picks
                          results: (run.item_results as Partial<GrocerRunView["results"][number]>[]).map((r) => ({
                            options: [],
                            pending: null,
                            query: r.want ?? "",
                            cacheKey: { canonicalId: null, itemKey: "" },
                            ...r,
                          })) as GrocerRunView["results"],
                        }
                      : null
                  }
                />
              ))}
              <form action={buildList} className="flex flex-col gap-2 px-2">
                <input type="hidden" name="weekId" value={week.id} />
                <SubmitButton variant="ghost" pendingText="Rebuilding…">
                  Rebuild from the plan
                </SubmitButton>
                <p className="text-center text-xs text-muted">
                  After changing the plan. Items you added and checked off are kept.
                </p>
              </form>
            </div>
          )}
        </div>
      )}
    </>
  );
}

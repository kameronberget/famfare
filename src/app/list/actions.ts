"use server";

import { headers } from "next/headers";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireParentMode } from "@/lib/dal";
import { getListItems, getPantry } from "@/lib/data/lists";
import { matchCanonical, parseIngredientLine, type UnitKind } from "@/lib/ingredients";
import { createShoppingListPage, InstacartError, isInstacartConfigured } from "@/lib/instacart";
import { toInstacartLineItems } from "@/lib/instacart-items";
import { buildShoppingList, type PlannedRecipe } from "@/lib/shopping";
import { restockState } from "@/lib/stuff";
import { formatWeek } from "@/lib/weeks";
import type { FormState } from "@/components/form";

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

// Same line on the old and new list: keep its check-off and "already have" state
const itemKey = (i: { canonical_ingredient_id: string | null; display_name: string }) =>
  i.canonical_ingredient_id ?? i.display_name.toLowerCase();

// Build (or rebuild) a week's list from its plan. Manual additions stay; the
// rest is regenerated, keeping what was already checked off or marked as had.
export async function buildList(formData: FormData) {
  const ctx = await requireParentMode();
  const weekId = text(formData, "weekId");
  const supabase = await createClient();

  const { data: week } = await supabase
    .from("meal_weeks")
    .select("id, week_start")
    .eq("id", weekId)
    .eq("family_id", ctx.family.id)
    .maybeSingle();
  if (!week) return;

  const [{ data: entries }, { data: canonicals }, pantry] = await Promise.all([
    supabase
      .from("meal_plan_entries")
      .select(
        `recipe_id, servings,
         recipes(servings, recipe_ingredients(canonical_ingredient_id, raw_text, quantity, unit, unit_kind, quantity_base, is_optional))`,
      )
      .eq("meal_week_id", weekId)
      .not("recipe_id", "is", null),
    supabase.from("canonical_ingredients").select("id, name, category, default_unit, default_unit_kind"),
    getPantry(ctx.family.id),
  ]);

  const plan: PlannedRecipe[] = (entries ?? []).map((e) => ({
    recipe_id: e.recipe_id!,
    recipe_servings: e.recipes?.servings === null || e.recipes?.servings === undefined ? null : Number(e.recipes.servings),
    planned_servings: e.servings === null ? null : Number(e.servings),
    ingredients: (e.recipes?.recipe_ingredients ?? []).map((i) => ({
      ...i,
      quantity: i.quantity === null ? null : Number(i.quantity),
      quantity_base: i.quantity_base === null ? null : Number(i.quantity_base),
      unit_kind: i.unit_kind as UnitKind | null,
    })),
  }));

  const lines = buildShoppingList(
    plan,
    (canonicals ?? []).map((c) => ({ ...c, default_unit_kind: c.default_unit_kind as UnitKind | null })),
    pantry,
  );

  // Find or create the week's list
  let { data: list } = await supabase
    .from("shopping_lists")
    .select("id")
    .eq("meal_week_id", weekId)
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!list) {
    ({ data: list } = await supabase
      .from("shopping_lists")
      .insert({
        family_id: ctx.family.id,
        meal_week_id: weekId,
        name: formatWeek(week.week_start),
        status: "active",
        created_by_member_id: ctx.me.id,
      })
      .select("id")
      .single());
  }
  if (!list) return;

  const previous = await getListItems(list.id);
  const kept = new Map(previous.filter((i) => !i.added_by_member_id).map((i) => [itemKey(i), i]));

  await supabase.from("shopping_list_items").delete().eq("shopping_list_id", list.id).is("added_by_member_id", null);
  if (lines.length > 0) {
    await supabase.from("shopping_list_items").insert(
      lines.map((line) => {
        const before = kept.get(itemKey(line));
        return {
          ...line,
          family_id: ctx.family.id,
          shopping_list_id: list.id,
          already_have: before ? before.already_have : line.already_have,
          is_checked: before?.is_checked ?? false,
        };
      }),
    );
  }

  // Our Stuff: anything someone said we're out of, or due within a week
  const { data: household } = await supabase
    .from("household_items")
    .select("id, name, brand, size, where_to_buy, needed_at, last_purchased_at, reorder_cadence_days")
    .eq("family_id", ctx.family.id)
    .is("archived_at", null);
  const onList = new Set(previous.filter((i) => i.household_item_id && !i.is_checked).map((i) => i.household_item_id));
  const dueItems = (household ?? []).filter((h) => {
    const state = restockState(h).kind;
    return (state === "needed" || state === "due") && !onList.has(h.id);
  });
  if (dueItems.length > 0) {
    await supabase.from("shopping_list_items").insert(
      dueItems.map((h) => ({
        family_id: ctx.family.id,
        shopping_list_id: list.id,
        household_item_id: h.id,
        display_name: [h.brand, h.name].filter(Boolean).join(" "),
        category: "Our Stuff",
        notes: [h.needed_at ? "We're out" : "Due this week", h.size, h.where_to_buy].filter(Boolean).join(" · "),
      })),
    );
  }

  refresh();
}

export async function setAlreadyHave(itemId: string, alreadyHave: boolean) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  await supabase
    .from("shopping_list_items")
    .update({ already_have: alreadyHave })
    .eq("id", itemId)
    .eq("family_id", ctx.family.id);
  refresh();
}

export async function addItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const listId = text(formData, "listId");
  const parsed = parseIngredientLine(text(formData, "item"));
  if (!parsed) return { error: "Type what you need, like “2 lb apples”." };

  const supabase = await createClient();
  const { data: canonicals } = await supabase.from("canonical_ingredients").select("id, name, aliases, category");
  const match = matchCanonical(parsed.name, canonicals ?? []);
  const category = canonicals?.find((c) => c.id === match?.id)?.category ?? "Other";

  const { error } = await supabase.from("shopping_list_items").insert({
    family_id: ctx.family.id,
    shopping_list_id: listId,
    canonical_ingredient_id: match?.id ?? null,
    display_name: parsed.name,
    quantity: parsed.quantity,
    unit: parsed.unit,
    category,
    added_by_member_id: ctx.me.id,
  });
  if (error) return { error: "Couldn't add that item." };

  refresh();
  return { message: `Added ${parsed.name}.` };
}

export async function removeItem(itemId: string) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  await supabase.from("shopping_list_items").delete().eq("id", itemId).eq("family_id", ctx.family.id);
  refresh();
}

export type OrderState = { error?: string; url?: string } | undefined;

// Hand the list to Instacart as a shopping-list page. The parent picks the
// store and checks out there; the run is recorded for attribution and history.
export async function orderOnInstacart(_prev: OrderState, formData: FormData): Promise<OrderState> {
  const ctx = await requireParentMode();
  if (!isInstacartConfigured()) return { error: "Instacart isn't connected yet." };

  const listId = text(formData, "listId");
  const supabase = await createClient();
  const { data: list } = await supabase
    .from("shopping_lists")
    .select("id, name")
    .eq("id", listId)
    .eq("family_id", ctx.family.id)
    .maybeSingle();
  if (!list) return { error: "That list no longer exists." };

  const lineItems = toInstacartLineItems(await getListItems(list.id));
  if (lineItems.length === 0) return { error: "Everything on the list is marked as already had." };

  const origin = (await headers()).get("origin") ?? "";
  const started = new Date().toISOString();
  try {
    const url = await createShoppingListPage({
      title: `${ctx.family.name}: ${list.name}`,
      lineItems,
      linkbackUrl: origin ? `${origin}/list` : undefined,
    });
    await supabase.from("grocery_order_runs").insert({
      family_id: ctx.family.id,
      shopping_list_id: list.id,
      requested_by_member_id: ctx.me.id,
      status: "awaiting_parent_checkout",
      instacart_list_url: url,
      items_total: lineItems.length,
      items_added: lineItems.length,
      started_at: started,
      finished_at: new Date().toISOString(),
    });
    refresh();
    return { url };
  } catch (err) {
    const message = err instanceof InstacartError ? err.message : "Instacart didn't respond.";
    return { error: `Couldn't create the Instacart list: ${message}` };
  }
}

// ---------------------------------------------------------------------------
// Pantry memory
// ---------------------------------------------------------------------------

export async function addPantryItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const kind = text(formData, "kind") === "always_have" ? "always_have" : "staple";
  const parsed = parseIngredientLine(text(formData, "item"));
  if (!parsed) return { error: "Type an item, like “1 gallon milk”." };

  const supabase = await createClient();
  const { data: canonicals } = await supabase.from("canonical_ingredients").select("id, name, aliases, category");
  const match = matchCanonical(parsed.name, canonicals ?? []);
  const canonical = canonicals?.find((c) => c.id === match?.id);

  const { error } = await supabase.from("pantry_items").insert({
    family_id: ctx.family.id,
    kind,
    canonical_ingredient_id: canonical?.id ?? null,
    display_name: canonical?.name ?? parsed.name.toLowerCase(),
    category: canonical?.category ?? null,
    quantity: kind === "staple" ? parsed.quantity : null,
    unit: kind === "staple" ? parsed.unit : null,
    created_by_member_id: ctx.me.id,
  });
  if (error?.code === "23505") return { error: `${parsed.name} is already in your pantry list.` };
  if (error) return { error: "Couldn't save that item." };

  refresh();
  return { message: `Saved ${canonical?.name ?? parsed.name}.` };
}

export async function removePantryItem(formData: FormData) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  await supabase.from("pantry_items").delete().eq("id", text(formData, "id")).eq("family_id", ctx.family.id);
  refresh();
}

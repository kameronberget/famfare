import "server-only";
import { createClient } from "@/lib/supabase/server";

export type ShoppingList = {
  id: string;
  name: string;
  status: string;
  meal_week_id: string | null;
  updated_at: string;
};

export type ListItem = {
  id: string;
  canonical_ingredient_id: string | null;
  display_name: string;
  quantity: number | null;
  unit: string | null;
  category: string | null;
  already_have: boolean;
  is_checked: boolean;
  source_recipe_ids: string[];
  added_by_member_id: string | null;
  household_item_id: string | null;
  notes: string | null;
};

export type PantryRow = {
  id: string;
  kind: "staple" | "always_have";
  canonical_ingredient_id: string | null;
  display_name: string;
  category: string | null;
  quantity: number | null;
  unit: string | null;
};

export async function getListForWeek(familyId: string, weekId: string): Promise<ShoppingList | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("shopping_lists")
    .select("id, name, status, meal_week_id, updated_at")
    .eq("family_id", familyId)
    .eq("meal_week_id", weekId)
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

export async function getListItems(listId: string): Promise<ListItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("shopping_list_items")
    .select(
      "id, canonical_ingredient_id, display_name, quantity, unit, category, already_have, is_checked, source_recipe_ids, added_by_member_id, household_item_id, notes",
    )
    .eq("shopping_list_id", listId)
    .order("category")
    .order("display_name");
  return (data ?? []).map((i) => ({ ...i, quantity: i.quantity === null ? null : Number(i.quantity) }));
}

export async function getPantry(familyId: string): Promise<PantryRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("pantry_items")
    .select("id, kind, canonical_ingredient_id, display_name, category, quantity, unit")
    .eq("family_id", familyId)
    .order("display_name");
  return (data ?? []).map((p) => ({
    ...p,
    kind: p.kind as PantryRow["kind"],
    quantity: p.quantity === null ? null : Number(p.quantity),
  }));
}

export async function getLatestInstacartRun(listId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("grocery_order_runs")
    .select("id, instacart_list_url, items_total, queued_at")
    .eq("shopping_list_id", listId)
    .not("instacart_list_url", "is", null)
    .order("queued_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

// Whether the family has an open list that "we're out" items join right away.
// Same rule as set_household_item_needed: the newest draft or active list from
// the last two weeks.
export async function hasOpenList(familyId: string) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("shopping_lists")
    .select("id", { count: "exact", head: true })
    .eq("family_id", familyId)
    .is("archived_at", null)
    .in("status", ["draft", "active"])
    .gt("created_at", new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString());
  return (count ?? 0) > 0;
}

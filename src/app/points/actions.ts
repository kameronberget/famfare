"use server";

import { refresh } from "next/cache";
import { requireFamily, requireParentMode } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";

// A kid asks to help make a meal on the plan (today or later). The database
// refuses anything else; a repeat ask is ignored.
export async function requestToCook(formData: FormData) {
  const ctx = await requireFamily();
  if (ctx.active.role !== "child") return;
  const note = String(formData.get("note") ?? "").trim().slice(0, 200) || null;

  const supabase = await createClient();
  await supabase.from("cook_requests").insert({
    family_id: ctx.family.id,
    meal_plan_entry_id: String(formData.get("entryId") ?? ""),
    member_id: ctx.active.id,
    note,
  });
  refresh();
}

// A kid takes back an ask a parent hasn't answered yet
export async function cancelCookRequest(formData: FormData) {
  const ctx = await requireFamily();
  const supabase = await createClient();
  await supabase
    .from("cook_requests")
    .delete()
    .eq("id", String(formData.get("id") ?? ""))
    .eq("member_id", ctx.active.id)
    .eq("status", "pending");
  refresh();
}

const DECISIONS = ["approved", "declined", "cooked", "not_cooked"] as const;
type Decision = (typeof DECISIONS)[number];

// Parents say yes or no, and afterwards whether the kid really cooked
// (which is what awards the cooking points)
export async function decideCookRequest(formData: FormData) {
  const ctx = await requireParentMode();
  const decision = String(formData.get("decision") ?? "");
  if (!(DECISIONS as readonly string[]).includes(decision)) return;

  const supabase = await createClient();
  await supabase
    .from("cook_requests")
    .update({ status: decision as Decision, decided_by_member_id: ctx.me.id, decided_at: new Date().toISOString() })
    .eq("id", String(formData.get("id") ?? ""))
    .eq("family_id", ctx.family.id);
  refresh();
}

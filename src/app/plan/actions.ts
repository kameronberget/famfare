"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireParentMode } from "@/lib/dal";
import { isMealSlot } from "@/lib/meals";
import { sendToFamily } from "@/lib/push";
import { formatWeek, weekDays } from "@/lib/weeks";
import type { FormState } from "@/components/form";

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function startWeek(formData: FormData) {
  const ctx = await requireParentMode();
  const weekStart = text(formData, "weekStart");
  if (!ISO_DATE.test(weekStart)) return;

  const supabase = await createClient();
  await supabase.from("meal_weeks").insert({ family_id: ctx.family.id, week_start: weekStart });
  refresh();
}

// Replace the ballot with the checked recipes. Removing an option also clears
// any votes already cast for it.
export async function saveOptions(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const weekId = text(formData, "weekId");
  const wanted = new Set(
    formData
      .getAll("option")
      .map(String)
      .filter((v) => isMealSlot(v.split(":")[0])),
  );

  const supabase = await createClient();
  const { data: current } = await supabase
    .from("meal_week_options")
    .select("id, recipe_id, meal_slot")
    .eq("meal_week_id", weekId)
    .eq("family_id", ctx.family.id);
  const existing = new Map((current ?? []).map((o) => [`${o.meal_slot}:${o.recipe_id}`, o]));

  const removed = [...existing.entries()].filter(([key]) => !wanted.has(key)).map(([, o]) => o);
  const added = [...wanted].filter((key) => !existing.has(key));

  for (const option of removed) {
    await supabase
      .from("meal_votes")
      .delete()
      .match({ meal_week_id: weekId, recipe_id: option.recipe_id, meal_slot: option.meal_slot });
  }
  if (removed.length > 0) {
    await supabase.from("meal_week_options").delete().in("id", removed.map((o) => o.id));
  }
  if (added.length > 0) {
    const { error } = await supabase.from("meal_week_options").insert(
      added.map((key) => {
        const [slot, recipeId] = key.split(":");
        return {
          family_id: ctx.family.id,
          meal_week_id: weekId,
          recipe_id: recipeId,
          meal_slot: slot,
          added_by_member_id: ctx.me.id,
        };
      }),
    );
    if (error) return { error: "Couldn't save the ballot." };
  }

  refresh();
  return { message: "Ballot saved." };
}

export async function openVoting(formData: FormData) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  const { data: week } = await supabase
    .from("meal_weeks")
    .update({ status: "voting", voting_opens_at: new Date().toISOString(), voting_closes_at: null })
    .eq("id", text(formData, "weekId"))
    .eq("family_id", ctx.family.id)
    .select("id, week_start")
    .maybeSingle();

  if (week) {
    // Notify the family's devices after responding, so the tap stays fast
    after(() =>
      sendToFamily(ctx.family.id, {
        title: "Time to vote! 🗳️",
        body: `The ballot for the ${formatWeek(week.week_start).toLowerCase()} is open. Pick the meals you want.`,
        url: "/vote",
        tag: `vote-${week.id}`,
      }),
    );
  }
  refresh();
}

export async function closeVoting(formData: FormData) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  await supabase
    .from("meal_weeks")
    .update({ voting_closes_at: new Date().toISOString() })
    .eq("id", text(formData, "weekId"))
    .eq("family_id", ctx.family.id);
  refresh();
}

export async function reopenVoting(formData: FormData) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  await supabase
    .from("meal_weeks")
    .update({ status: "voting", voting_closes_at: null, finalized_at: null, finalized_by_member_id: null })
    .eq("id", text(formData, "weekId"))
    .eq("family_id", ctx.family.id);
  refresh();
}

export async function setVeto(formData: FormData) {
  const ctx = await requireParentMode();
  const veto = formData.get("veto") === "1";
  const supabase = await createClient();
  await supabase
    .from("meal_week_options")
    .update({
      vetoed_at: veto ? new Date().toISOString() : null,
      veto_reason: veto ? text(formData, "reason") || null : null,
    })
    .eq("id", text(formData, "optionId"))
    .eq("family_id", ctx.family.id);
  refresh();
}

// Save the week's plan from the grid. Each cell is "recipe:<id>", "label:<text>" or empty.
export async function savePlan(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const weekId = text(formData, "weekId");

  const supabase = await createClient();
  const { data: week } = await supabase
    .from("meal_weeks")
    .select("id, week_start, status")
    .eq("id", weekId)
    .eq("family_id", ctx.family.id)
    .maybeSingle();
  if (!week) return { error: "That week no longer exists." };
  const firstTimePlanned = week.status !== "planned" && week.status !== "locked";

  const { data: tallies } = await supabase
    .from("meal_week_option_tallies")
    .select("recipe_id, meal_slot, vote_count")
    .eq("meal_week_id", weekId);
  const votesFor = (recipeId: string, slot: string) =>
    tallies?.find((t) => t.recipe_id === recipeId && t.meal_slot === slot)?.vote_count ?? null;

  const days = new Set(weekDays(week.week_start));
  // The form renders each cell twice (desktop grid and phone cards), so every
  // cell arrives twice; keep one value per cell
  const cells = new Map<string, string>();
  for (const [key, raw] of formData.entries()) {
    if (key.startsWith("cell:") && typeof raw === "string" && raw) cells.set(key, raw);
  }
  const entries = [];
  for (const [key, raw] of cells) {
    const [, date, slot] = key.split(":");
    if (!days.has(date) || !isMealSlot(slot)) continue;

    const [kind, ...rest] = raw.split(":");
    const value = rest.join(":");
    if (kind === "recipe") {
      entries.push({
        family_id: ctx.family.id,
        meal_week_id: weekId,
        plan_date: date,
        meal_slot: slot,
        recipe_id: value,
        vote_count: votesFor(value, slot),
        chosen_by_member_id: ctx.me.id,
      });
    } else if (kind === "label" && value) {
      entries.push({
        family_id: ctx.family.id,
        meal_week_id: weekId,
        plan_date: date,
        meal_slot: slot,
        custom_label: value,
        chosen_by_member_id: ctx.me.id,
      });
    }
  }

  // Change only what changed: meals kept in place keep their ratings and
  // kids' cooking asks (and the points earned from them), which hang off the entry
  const sameMeal = (e: { plan_date: string; meal_slot: string; recipe_id?: string | null; custom_label?: string | null }) =>
    `${e.plan_date}|${e.meal_slot}|${e.recipe_id ?? ""}|${e.recipe_id ? "" : (e.custom_label ?? "")}`;
  const { data: existing, error: readError } = await supabase
    .from("meal_plan_entries")
    .select("id, plan_date, meal_slot, recipe_id, custom_label")
    .eq("meal_week_id", weekId);
  if (readError) return { error: "Couldn't save the plan." };
  const wanted = new Set(entries.map(sameMeal));
  const have = new Set((existing ?? []).map(sameMeal));
  const removed = (existing ?? []).filter((e) => !wanted.has(sameMeal(e))).map((e) => e.id);
  const added = entries.filter((e) => !have.has(sameMeal(e)));

  if (removed.length > 0) {
    const { error } = await supabase.from("meal_plan_entries").delete().in("id", removed);
    if (error) return { error: "Couldn't save the plan." };
  }
  if (added.length > 0) {
    const { error } = await supabase.from("meal_plan_entries").insert(added);
    if (error) return { error: "Couldn't save the plan." };
  }

  await supabase
    .from("meal_weeks")
    .update({
      status: "planned",
      voting_closes_at: new Date().toISOString(),
      finalized_at: new Date().toISOString(),
      finalized_by_member_id: ctx.me.id,
    })
    .eq("id", weekId);

  // Announce the plan once; later edits don't re-notify
  if (firstTimePlanned) {
    after(() =>
      sendToFamily(ctx.family.id, {
        title: "The meals are set 🍽️",
        body: `See what's for dinner in the ${formatWeek(week.week_start).toLowerCase()}.`,
        url: "/",
        tag: `plan-${week.id}`,
      }),
    );
  }

  refresh();
  return { message: "Plan saved. Everyone can see it on the home screen." };
}

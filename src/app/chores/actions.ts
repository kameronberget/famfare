"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import type { FormState } from "@/components/form";
import { ALL_DAYS, parseDays } from "@/lib/chores";
import { requireFamily, requireParentMode } from "@/lib/dal";
import { isIsoDate } from "@/lib/calendar";
import { createClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/weeks";

// Create or edit a chore. Assigned chores carry each kid's own days
// (form fields "days:<kidId>"); pool chores carry their open days ("days:pool").
export async function saveChore(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const id = String(formData.get("id") ?? "") || null;
  const title = String(formData.get("title") ?? "").trim().slice(0, 80);
  if (!title) return { error: "Give the chore a name." };
  const points = Number(formData.get("points"));
  if (!Number.isInteger(points) || points < 1 || points > 100) return { error: "Points should be a whole number from 1 to 100." };
  const kind = formData.get("kind") === "pool" ? "pool" : "assigned";
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 300) || null;

  const kids = ctx.members.filter((m) => m.role === "child");
  const schedule = kids
    .map((kid) => ({ member_id: kid.id, days: parseDays(formData.getAll(`days:${kid.id}`)) }))
    .filter((a) => a.days.length > 0);
  const poolDays = parseDays(formData.getAll("days:pool"));
  if (kind === "assigned" && schedule.length === 0) return { error: "Pick at least one day for at least one kid." };
  if (kind === "pool" && poolDays.length === 0) return { error: "Pick the days this chore is open." };

  const supabase = await createClient();
  const fields = { title, notes, points, kind, pool_days: kind === "pool" ? poolDays : ALL_DAYS };
  const { data: chore, error } = id
    ? await supabase.from("chores").update(fields).eq("id", id).eq("family_id", ctx.family.id).select("id").single()
    : await supabase
        .from("chores")
        .insert({ ...fields, family_id: ctx.family.id, created_by_member_id: ctx.me.id })
        .select("id")
        .single();
  if (error || !chore) return { error: "Couldn't save the chore." };

  // Replace the schedule; past completions (and their points) are untouched
  const keep = kind === "assigned" ? schedule : [];
  const { error: clearError } = await supabase
    .from("chore_assignments")
    .delete()
    .eq("chore_id", chore.id)
    .not("member_id", "in", `(${keep.map((a) => a.member_id).join(",") || "00000000-0000-0000-0000-000000000000"})`);
  if (clearError) return { error: "Couldn't save the schedule." };
  if (keep.length > 0) {
    const { error: scheduleError } = await supabase
      .from("chore_assignments")
      .upsert(
        keep.map((a) => ({ ...a, family_id: ctx.family.id, chore_id: chore.id })),
        { onConflict: "chore_id,member_id" },
      );
    if (scheduleError) return { error: "Couldn't save the schedule." };
  }
  redirect("/chores");
}

export async function archiveChore(formData: FormData) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  await supabase
    .from("chores")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", String(formData.get("id") ?? ""))
    .eq("family_id", ctx.family.id);
  redirect("/chores");
}

// Mark a chore done or not done. Kids: their own chores, today only. Parents
// (overriding): any kid, any day in the past week. The database checks the
// chore was actually due and awards or takes back the points.
export async function setChoreDone(formData: FormData) {
  const ctx = await requireFamily();
  const isParent = ctx.active.role === "parent";
  const choreId = String(formData.get("choreId") ?? "");
  const date = String(formData.get("date") ?? "");
  const done = formData.get("done") === "1";
  const memberId = isParent ? String(formData.get("memberId") ?? "") : ctx.active.id;
  if (!isIsoDate(date) || !memberId) return;
  if (!isParent && date !== todayIn(ctx.family.timezone)) return;

  const supabase = await createClient();
  if (done) {
    await supabase.from("chore_completions").insert({
      family_id: ctx.family.id,
      chore_id: choreId,
      member_id: memberId,
      due_date: date,
      marked_by_member_id: ctx.active.id,
    });
  } else {
    // Kids undo their own; parents send the kid who did it
    await supabase
      .from("chore_completions")
      .delete()
      .eq("chore_id", choreId)
      .eq("due_date", date)
      .eq("member_id", memberId);
  }
  refresh();
}

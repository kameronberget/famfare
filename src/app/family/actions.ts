"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_MEMBER_COOKIE, requireParentMode } from "@/lib/dal";
import { avatarUrlFor } from "@/lib/avatars";
import { isGrocerKey } from "@/lib/grocers/registry";
import type { FormState } from "@/components/form";

const PIN_PATTERN = /^[0-9]{4,6}$/;

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

export async function renameFamily(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const name = text(formData, "name");
  if (!name) return { error: "Give your family a name." };

  const supabase = await createClient();
  const { error } = await supabase.from("families").update({ name }).eq("id", ctx.family.id);
  if (error) return { error: "Couldn't rename your family." };

  refresh();
  return { message: "Saved." };
}

export async function addChild(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const name = text(formData, "name");
  const pin = text(formData, "pin");

  if (!name) return { error: "Enter your kid's name." };
  if (pin && !PIN_PATTERN.test(pin)) return { error: "PINs are 4 to 6 digits." };

  const supabase = await createClient();
  const { data: child, error } = await supabase
    .from("family_members")
    .insert({
      family_id: ctx.family.id,
      role: "child",
      display_name: name,
      avatar_url: avatarUrlFor(text(formData, "avatar")),
    })
    .select("id")
    .single();
  if (error || !child) return { error: "Couldn't add that profile." };

  if (pin) {
    const { error: pinError } = await supabase.rpc("set_member_pin", {
      p_member_id: child.id,
      p_pin: pin,
    });
    if (pinError) {
      refresh();
      return { error: `${name} was added, but the PIN didn't save. Set it below.` };
    }
  }

  refresh();
  return { message: `${name} is ready to vote.` };
}

export async function updateChild(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const name = text(formData, "name");
  if (!name) return { error: "Enter a name." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("family_members")
    .update({ display_name: name, avatar_url: avatarUrlFor(text(formData, "avatar")) })
    .eq("id", text(formData, "id"))
    .eq("family_id", ctx.family.id)
    .eq("role", "child");
  if (error) return { error: "Couldn't save changes." };

  refresh();
  return { message: "Saved." };
}

export async function setChildPin(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireParentMode();
  const pin = text(formData, "pin");
  if (!PIN_PATTERN.test(pin)) return { error: "PINs are 4 to 6 digits." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_member_pin", {
    p_member_id: text(formData, "id"),
    p_pin: pin,
  });
  if (error) return { error: "Couldn't set that PIN." };

  refresh();
  return { message: "PIN saved." };
}

export async function clearChildPin(formData: FormData) {
  await requireParentMode();
  const supabase = await createClient();
  await supabase.rpc("clear_member_pin", { p_member_id: text(formData, "id") });
  refresh();
}

// Archive rather than delete, so past votes and plans keep their history.
export async function removeChild(formData: FormData) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  await supabase
    .from("family_members")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", text(formData, "id"))
    .eq("family_id", ctx.family.id)
    .eq("role", "child");
  refresh();
}

export type InviteState = { error?: string; inviteUrl?: string } | undefined;

// The raw code exists only in this response; the database keeps its hash.
export async function createInvite(): Promise<InviteState> {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  const { data: code, error } = await supabase.rpc("create_family_invite", {
    p_family_id: ctx.family.id,
  });
  if (error || !code) return { error: "Couldn't create an invite link." };

  const origin = (await headers()).get("origin") ?? "";
  refresh();
  return { inviteUrl: `${origin}/invite/${code}` };
}

export async function revokeInvite(formData: FormData) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  await supabase
    .from("family_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", text(formData, "id"))
    .eq("family_id", ctx.family.id);
  refresh();
}

export async function leaveFamily(): Promise<FormState> {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_family", { p_family_id: ctx.family.id });
  if (error) {
    return {
      error:
        error.code === "22023"
          ? "You're the only parent. Invite another parent first, or delete the family."
          : "Couldn't leave the family.",
    };
  }

  (await cookies()).delete(ACTIVE_MEMBER_COOKIE);
  redirect("/onboarding");
}

export async function deleteFamily(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  if (text(formData, "confirm") !== ctx.family.name) {
    return { error: `Type "${ctx.family.name}" to confirm.` };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("families").delete().eq("id", ctx.family.id);
  if (error) return { error: "Couldn't delete the family." };

  (await cookies()).delete(ACTIVE_MEMBER_COOKIE);
  redirect("/onboarding");
}

// Which stores show on the shopping list (families.settings.grocers), and the
// family's shopping preferences for picking products (settings.shopping_preferences)
export async function saveGrocers(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const grocers = formData.getAll("grocer").map(String).filter(isGrocerKey);
  const preferences = text(formData, "shopping_preferences").slice(0, 600);
  const supabase = await createClient();
  const { data: family } = await supabase.from("families").select("settings").eq("id", ctx.family.id).single();
  const settings = family?.settings && typeof family.settings === "object" && !Array.isArray(family.settings) ? family.settings : {};
  const { error } = await supabase
    .from("families")
    .update({ settings: { ...settings, grocers, shopping_preferences: preferences || null } })
    .eq("id", ctx.family.id);
  if (error) return { error: "Couldn't save your stores." };
  refresh();
  return { message: "Saved." };
}

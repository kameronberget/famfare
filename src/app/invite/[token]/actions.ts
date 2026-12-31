"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/dal";
import { endStaleSession, isMissingAccountError } from "@/lib/stale-session";
import type { FormState } from "@/components/form";

export async function acceptInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const token = String(formData.get("token") ?? "");
  const displayName = String(formData.get("displayName") ?? "").trim();
  if (!displayName) return { error: "Tell us what your family calls you." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_family_invite", {
    p_code: token,
    p_display_name: displayName,
  });

  if (isMissingAccountError(error)) await endStaleSession();
  if (error?.code === "23505") {
    return { error: "You're already in a family. Leave it first to join this one." };
  }
  if (error) return { error: "This invite is no longer valid. Ask for a new link." };

  redirect("/");
}

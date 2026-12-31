"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/dal";
import { endStaleSession, isMissingAccountError } from "@/lib/stale-session";
import type { FormState } from "@/components/form";

export async function createFamily(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const familyName = String(formData.get("familyName") ?? "").trim();
  const displayName = String(formData.get("displayName") ?? "").trim();

  if (!familyName) return { error: "Give your family a name." };
  if (!displayName) return { error: "Tell us what your family calls you." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_family", {
    p_name: familyName,
    p_display_name: displayName,
  });

  if (isMissingAccountError(error)) await endStaleSession();
  // 23505: already in a family, so there's nothing to set up
  if (error && error.code !== "23505") {
    return { error: "We couldn't create your family. Try again." };
  }

  redirect("/family?welcome=1");
}

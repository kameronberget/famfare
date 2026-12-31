import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_MEMBER_COOKIE } from "@/lib/dal";

// getClaims() trusts a correctly signed session token without asking Auth whether
// the account still exists. If the account was deleted (or a local database was
// reset), writes keyed to the user fail with a foreign-key error on *_user_id.
export function isMissingAccountError(error: { code?: string; message?: string } | null) {
  return error?.code === "23503" && /user_id_fkey/.test(error.message ?? "");
}

// Clear the dead session and send the person to sign in again.
export async function endStaleSession(): Promise<never> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).delete(ACTIVE_MEMBER_COOKIE);
  redirect("/login?error=session");
}

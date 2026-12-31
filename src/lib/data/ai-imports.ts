import "server-only";
import { createClient } from "@/lib/supabase/server";

// Free plan: "a small monthly AI import allowance" (docs/PLAN.md). Imports read
// from a page's recipe markup don't use AI and don't count.
export const FREE_AI_IMPORTS_PER_MONTH = 10;

export async function aiImportAllowance(familyId: string): Promise<{ used: number; limit: number | null }> {
  const supabase = await createClient();
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const [{ data: subscription }, { count }] = await Promise.all([
    supabase.from("subscriptions").select("plan").eq("family_id", familyId).maybeSingle(),
    supabase
      .from("recipes")
      .select("id", { count: "exact", head: true })
      .eq("family_id", familyId)
      .eq("raw_extract_json->>method", "ai")
      .gte("created_at", monthStart.toISOString()),
  ]);

  const unlimited = subscription?.plan === "pro" || subscription?.plan === "founding_free_for_life";
  return { used: count ?? 0, limit: unlimited ? null : FREE_AI_IMPORTS_PER_MONTH };
}

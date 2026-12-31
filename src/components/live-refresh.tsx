"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

type Table = "meal_weeks" | "shopping_lists" | "household_items";

// Re-renders the page when another family member changes votes, the ballot or
// the shopping list. Child rows touch their parent row (meal_weeks or
// shopping_lists, via triggers), so watching the parent also catches deletes,
// which Realtime can't filter by family.
// Supabase Realtime applies RLS, so only this family's changes arrive.
export function LiveRefresh({ familyId, tables }: { familyId: string; tables: Table[] }) {
  const router = useRouter();
  const key = tables.join(",");

  useEffect(() => {
    const supabase = createClient();
    let channel: RealtimeChannel | null = null;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 250);
    };

    (async () => {
      // Join with the signed-in session; joining before it loads would subscribe
      // anonymously, and RLS would hide every change.
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;

      channel = supabase.channel(`family:${familyId}:${key}`);
      for (const table of key.split(",")) {
        channel.on(
          "postgres_changes",
          { event: "*", schema: "public", table, filter: `family_id=eq.${familyId}` },
          refresh,
        );
      }
      channel.subscribe();
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [familyId, key, router]);

  return null;
}

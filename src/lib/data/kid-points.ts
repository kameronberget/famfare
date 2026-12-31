import "server-only";
import { cache } from "react";
import { allRows } from "@/lib/data/paging";
import { badgesFor, levelFor, totalPoints, type Level } from "@/lib/kid-points";
import { createClient } from "@/lib/supabase/server";

export type PointEntry = { id: string; member_id: string; kind: string; points: number; label: string; created_at: string };

export type KidStanding = {
  total: number;
  thisWeek: number;
  level: Level;
  badges: ReturnType<typeof badgesFor>;
  recent: PointEntry[];
};

// Every kid's points, level and badges, plus this week's points for the
// leaderboard. Cached per request (kid ids comma-joined so the key compares by value).
export const getKidStandings = cache(async (familyId: string, kidIdList: string, weekStartIso: string): Promise<Map<string, KidStanding>> => {
  const kidIds = kidIdList ? kidIdList.split(",") : [];
  const supabase = await createClient();
  const entries = await allRows<PointEntry>((from, to) =>
    supabase
      .from("kid_points")
      .select("id, member_id, kind, points, label, created_at")
      .eq("family_id", familyId)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );

  return new Map(
    kidIds.map((id): [string, KidStanding] => {
      const mine = entries.filter((e) => e.member_id === id);
      const total = totalPoints(mine);
      return [
        id,
        {
          total,
          thisWeek: totalPoints(mine.filter((e) => e.created_at >= weekStartIso)),
          level: levelFor(total),
          badges: badgesFor(mine),
          recent: mine.slice(0, 12),
        },
      ];
    }),
  );
});

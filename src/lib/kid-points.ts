// The kids' game: points (awarded by database triggers, see the kid_points
// migration), kitchen-themed levels, and badges. Pure, for testing.

export type PointKind = "vote" | "rating" | "restock" | "cooking" | "chore";

// Must match the trigger values in supabase/migrations/*_kid_points.sql.
// Chores are worth whatever their parent set.
export const POINTS: Record<Exclude<PointKind, "chore">, number> = { vote: 5, rating: 2, restock: 3, cooking: 20 };

export const WAYS_TO_EARN: { kind: PointKind; points: string; label: string; detail: string }[] = [
  { kind: "cooking", points: `+${POINTS.cooking}`, label: "Help cook a meal", detail: "A parent says you did it" },
  { kind: "chore", points: "+?", label: "Do chores", detail: "Each chore shows its points" },
  { kind: "vote", points: `+${POINTS.vote}`, label: "Vote on the menu", detail: "Once each week" },
  { kind: "restock", points: `+${POINTS.restock}`, label: "Say “we’re out”", detail: "In Our Stuff" },
  { kind: "rating", points: `+${POINTS.rating}`, label: "Rate a meal", detail: "Each meal you rate" },
];

const LEVELS = [
  { at: 0, name: "Taste Tester", emoji: "🥄" },
  { at: 25, name: "Kitchen Helper", emoji: "🧑‍🍳" },
  { at: 60, name: "Junior Chef", emoji: "🍳" },
  { at: 120, name: "Sous Chef", emoji: "🔪" },
  { at: 200, name: "Head Chef", emoji: "👨‍🍳" },
  { at: 350, name: "Master Chef", emoji: "🏆" },
  { at: 500, name: "Legendary Chef", emoji: "👑" },
] as const;

export type Level = {
  number: number;
  name: string;
  emoji: string;
  // Progress toward the next level; null at the top
  next: { name: string; at: number; toGo: number; progress: number } | null;
};

export function levelFor(total: number): Level {
  let index = 0;
  for (let i = 0; i < LEVELS.length; i++) if (total >= LEVELS[i].at) index = i;
  const current = LEVELS[index];
  const upcoming = LEVELS[index + 1];
  return {
    number: index + 1,
    name: current.name,
    emoji: current.emoji,
    next: upcoming
      ? {
          name: upcoming.name,
          at: upcoming.at,
          toGo: upcoming.at - total,
          progress: (total - current.at) / (upcoming.at - current.at),
        }
      : null,
  };
}

type Badge = { key: string; name: string; emoji: string; detail: string; earned: boolean };

const BADGES: { key: string; name: string; emoji: string; detail: string; kind: PointKind; count: number }[] = [
  { key: "first-vote", name: "First Vote", emoji: "🗳️", detail: "Vote on a weekly menu", kind: "vote", count: 1 },
  { key: "regular-voter", name: "Every Week", emoji: "📅", detail: "Vote in 4 different weeks", kind: "vote", count: 4 },
  { key: "food-critic", name: "Food Critic", emoji: "⭐", detail: "Rate 10 meals", kind: "rating", count: 10 },
  { key: "eagle-eye", name: "Eagle Eye", emoji: "🦅", detail: "Spot 5 things we ran out of", kind: "restock", count: 5 },
  { key: "little-chef", name: "Little Chef", emoji: "🧁", detail: "Help cook your first meal", kind: "cooking", count: 1 },
  { key: "kitchen-pro", name: "Kitchen Pro", emoji: "🥘", detail: "Help cook 5 meals", kind: "cooking", count: 5 },
  { key: "helping-hand", name: "Helping Hand", emoji: "🧹", detail: "Finish 5 chores", kind: "chore", count: 5 },
  { key: "chore-champion", name: "Chore Champion", emoji: "🏅", detail: "Finish 25 chores", kind: "chore", count: 25 },
];

export function badgesFor(entries: { kind: string }[]): Badge[] {
  const counts = new Map<string, number>();
  for (const e of entries) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
  return BADGES.map(({ kind, count, ...badge }) => ({ ...badge, earned: (counts.get(kind) ?? 0) >= count }));
}

export function totalPoints(entries: { points: number }[]) {
  return entries.reduce((sum, e) => sum + e.points, 0);
}

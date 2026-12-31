import type { PushPayload } from "./push";
import { formatWeek } from "./weeks";

function joinNames(names: string[]) {
  if (names.length <= 1) return names.join("");
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

// The voting-night reminder, or null when everyone has voted
export function voteReminder(
  week: { id: string; week_start: string },
  waiting: string[],
): PushPayload | null {
  if (waiting.length === 0) return null;
  const who = waiting.length > 3 ? `${waiting.length} people` : joinNames(waiting);
  return {
    title: "Don't forget to vote! 🗳️",
    body: `${who} ${waiting.length === 1 ? "hasn't" : "haven't"} picked meals for the ${formatWeek(week.week_start).toLowerCase()} yet.`,
    url: "/vote",
    tag: `vote-${week.id}`,
  };
}

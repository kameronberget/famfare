// Which chores are due on a day, and whether they're done. Pure, for testing.

import { dayOfWeek } from "@/lib/weeks";

export const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"] as const;
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export type Chore = { id: string; title: string; notes: string | null; points: number; kind: string; pool_days: number[] };
export type ChoreAssignment = { chore_id: string; member_id: string; days: number[] };
export type ChoreCompletion = { id: string; chore_id: string; member_id: string; due_date: string };

export type DueChore = {
  chore: Chore;
  // The kid it's assigned to; null for a pool chore anyone can do
  memberId: string | null;
  // Set once done (for a pool chore, by whichever kid did it)
  completion: ChoreCompletion | null;
};

// "Mon, Wed, Fri", "Every day", "Weekdays", "Weekends"
export function daysLabel(days: number[]) {
  const set = [...new Set(days)].sort();
  if (set.length === 7) return "Every day";
  if (set.join() === "1,2,3,4,5") return "Weekdays";
  if (set.join() === "0,6") return "Weekends";
  return set.map((d) => DAY_NAMES[d].slice(0, 3)).join(", ");
}

export function choresDueOn(
  date: string,
  data: { chores: Chore[]; assignments: ChoreAssignment[]; completions: ChoreCompletion[] },
): DueChore[] {
  const dow = dayOfWeek(date);
  const done = data.completions.filter((c) => c.due_date === date);
  const due: DueChore[] = [];
  for (const chore of data.chores) {
    if (chore.kind === "pool") {
      if (chore.pool_days.includes(dow)) {
        due.push({ chore, memberId: null, completion: done.find((c) => c.chore_id === chore.id) ?? null });
      }
      continue;
    }
    for (const a of data.assignments) {
      if (a.chore_id === chore.id && a.days.includes(dow)) {
        due.push({
          chore,
          memberId: a.member_id,
          completion: done.find((c) => c.chore_id === chore.id && c.member_id === a.member_id) ?? null,
        });
      }
    }
  }
  return due;
}

// Reads day checkboxes ("days:<key>" = "0".."6") into sorted day numbers
export function parseDays(values: FormDataEntryValue[]) {
  return [...new Set(values.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
}

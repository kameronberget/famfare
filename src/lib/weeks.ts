// Family weeks are plain calendar dates (YYYY-MM-DD) in the family's timezone.

export function todayIn(timezone: string, now = new Date()): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function toUtcDate(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(isoDate: string, days: number): string {
  const date = toUtcDate(isoDate);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// 0 = Sunday ... 6 = Saturday
export function dayOfWeek(isoDate: string): number {
  return toUtcDate(isoDate).getUTCDay();
}

export function weekStartFor(isoDate: string, weekStartsOn: number): string {
  const offset = (dayOfWeek(isoDate) - weekStartsOn + 7) % 7;
  return addDays(isoDate, -offset);
}

export function weekDays(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export function familyWeeks(family: { timezone: string; week_starts_on: number }, now = new Date()) {
  const today = todayIn(family.timezone, now);
  const thisWeek = weekStartFor(today, family.week_starts_on);
  return { today, thisWeek, nextWeek: addDays(thisWeek, 7) };
}

export function formatDay(isoDate: string, style: "short" | "long" = "short"): string {
  return toUtcDate(isoDate).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: style === "long" ? "long" : "short",
    month: "short",
    day: "numeric",
  });
}

export function formatWeek(weekStart: string): string {
  return `Week of ${toUtcDate(weekStart).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  })}`;
}

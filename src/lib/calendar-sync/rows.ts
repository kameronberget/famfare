// What the family calendar shows for a parent's synced events, by how they
// chose to share that calendar. Pure, for testing.

import type { RemoteEvent } from "./providers";

export type ShareMode = "details" | "busy" | "off";

export const SHARE_MODE_LABELS: Record<ShareMode, string> = {
  details: "Show details",
  busy: "Show as busy",
  off: "Don't share",
};

export function isShareMode(value: unknown): value is ShareMode {
  return value === "details" || value === "busy" || value === "off";
}

export function syncedEventRows(
  events: RemoteEvent[],
  source: {
    id: string;
    familyId: string;
    ownerMemberId: string;
    ownerName: string;
    mode: ShareMode;
    // Feeds: who the events are for and what kind they are (default: the owner, "other")
    memberIds?: string[];
    eventType?: "school" | "sports" | "party" | "appointment" | "activity" | "work" | "other";
  },
) {
  if (source.mode === "off") return [];
  return events
    // Free time ("working elsewhere", reminders) doesn't make anyone busy
    .filter((e) => source.mode === "details" || !e.free)
    .map((e) => {
      const showDetails = source.mode === "details" && !e.private;
      return {
        family_id: source.familyId,
        source: "calendar" as const,
        calendar_source_id: source.id,
        external_uid: e.uid,
        title: showDetails ? e.title : `${source.ownerName} busy`,
        description: showDetails ? e.description : null,
        location: showDetails ? e.location : null,
        starts_at: e.starts_at,
        ends_at: e.ends_at,
        all_day: e.all_day,
        member_ids: source.memberIds ?? [source.ownerMemberId],
        event_type: source.eventType ?? ("other" as const),
        visibility: "family" as const,
        cancelled_at: null,
      };
    });
}

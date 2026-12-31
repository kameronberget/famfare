// Reads a parent's calendars and their events from Google Calendar or
// Microsoft Graph into one shape. The mapping functions are pure for testing.

import { addDays } from "@/lib/weeks";
import { isIsoDate, localDate, zonedToUtc } from "@/lib/calendar";
import type { Provider } from "@/lib/oauth-providers";

export type RemoteCalendar = { id: string; name: string; color: string | null; primary: boolean; canWrite: boolean };

export type RemoteEvent = {
  uid: string;
  title: string;
  location: string | null;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  // Marked private in the source calendar: shared only as "busy", whatever the setting
  private: boolean;
  // Shown as free time (e.g. an all-day reminder); left out when sharing as busy
  free: boolean;
};

export class CalendarApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

// Stop paging after this many events per calendar and window
const MAX_EVENTS = 1000;

async function request(url: string, accessToken: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const res = await fetch(url, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  if (!res.ok) throw new CalendarApiError(`Calendar request failed (${res.status})`, res.status);
  return res.status === 204 ? null : res.json();
}

function getJson(url: string, accessToken: string, headers: Record<string, string> = {}) {
  return request(url, accessToken, { headers });
}

function text(value: unknown, max: number) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
}

// All-day dates are calendar days in the family's timezone, whatever zone the
// provider reports them in; ends are exclusive
function allDayTiming(startDate: string, endDate: string | null, timezone: string) {
  const end = endDate && isIsoDate(endDate) && endDate > startDate ? endDate : addDays(startDate, 1);
  return {
    starts_at: zonedToUtc(startDate, "00:00", timezone).toISOString(),
    ends_at: zonedToUtc(end, "00:00", timezone).toISOString(),
    all_day: true,
  };
}

// ---------------------------------------------------------------------------
// Google Calendar
// ---------------------------------------------------------------------------

type GoogleTime = { date?: string; dateTime?: string };
export type GoogleEvent = {
  id: string;
  status?: string;
  summary?: string;
  location?: string;
  description?: string;
  start?: GoogleTime;
  end?: GoogleTime;
  visibility?: string;
  transparency?: string;
};

export function fromGoogleEvent(e: GoogleEvent, timezone: string): RemoteEvent | null {
  if (e.status === "cancelled" || !e.start) return null;
  let timing;
  if (e.start.date && isIsoDate(e.start.date)) {
    timing = allDayTiming(e.start.date, e.end?.date ?? null, timezone);
  } else if (e.start.dateTime && !Number.isNaN(Date.parse(e.start.dateTime))) {
    const end = e.end?.dateTime ? new Date(e.end.dateTime) : null;
    const start = new Date(e.start.dateTime);
    timing = { starts_at: start.toISOString(), ends_at: end && end >= start ? end.toISOString() : null, all_day: false };
  } else {
    return null;
  }
  return {
    uid: e.id,
    title: text(e.summary, 200) ?? "(No title)",
    location: text(e.location, 300),
    description: text(e.description, 1000),
    ...timing,
    private: e.visibility === "private" || e.visibility === "confidential",
    free: e.transparency === "transparent",
  };
}

async function googleCalendars(accessToken: string): Promise<RemoteCalendar[]> {
  const data = await getJson("https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader", accessToken);
  return (
    data.items ?? []
  ).map((c: { id: string; summary?: string; summaryOverride?: string; backgroundColor?: string; primary?: boolean; accessRole?: string }) => ({
    id: c.id,
    name: c.summaryOverride ?? c.summary ?? c.id,
    color: c.backgroundColor ?? null,
    primary: Boolean(c.primary),
    canWrite: c.accessRole === "owner" || c.accessRole === "writer",
  }));
}

async function googleEvents(accessToken: string, calendarId: string, from: Date, to: Date, timezone: string) {
  const events: RemoteEvent[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      timeMin: from.toISOString(),
      timeMax: to.toISOString(),
      // Expands recurring events into their occurrences
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "250",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const data = await getJson(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params}`,
      accessToken,
    );
    for (const item of data.items ?? []) {
      const event = fromGoogleEvent(item, timezone);
      if (event) events.push(event);
    }
    pageToken = data.nextPageToken;
  } while (pageToken && events.length < MAX_EVENTS);
  return events;
}

// ---------------------------------------------------------------------------
// Microsoft Graph (Outlook.com and Microsoft 365)
// ---------------------------------------------------------------------------

export type GraphEvent = {
  id: string;
  subject?: string;
  bodyPreview?: string;
  location?: { displayName?: string };
  // Requested in UTC (Prefer header), so dateTime has no offset
  start?: { dateTime?: string };
  end?: { dateTime?: string };
  isAllDay?: boolean;
  isCancelled?: boolean;
  showAs?: string;
  sensitivity?: string;
};

function graphUtc(dateTime: string | undefined) {
  if (!dateTime) return null;
  const date = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(dateTime) ? dateTime : `${dateTime}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function fromGraphEvent(e: GraphEvent, timezone: string): RemoteEvent | null {
  if (e.isCancelled) return null;
  let timing;
  if (e.isAllDay) {
    const startDate = e.start?.dateTime?.slice(0, 10);
    if (!startDate || !isIsoDate(startDate)) return null;
    timing = allDayTiming(startDate, e.end?.dateTime?.slice(0, 10) ?? null, timezone);
  } else {
    const start = graphUtc(e.start?.dateTime);
    if (!start) return null;
    const end = graphUtc(e.end?.dateTime);
    timing = { starts_at: start.toISOString(), ends_at: end && end >= start ? end.toISOString() : null, all_day: false };
  }
  return {
    uid: e.id,
    title: text(e.subject, 200) ?? "(No title)",
    location: text(e.location?.displayName, 300),
    description: text(e.bodyPreview, 1000),
    ...timing,
    private: e.sensitivity === "private" || e.sensitivity === "confidential",
    free: e.showAs === "free",
  };
}

async function graphCalendars(accessToken: string): Promise<RemoteCalendar[]> {
  const data = await getJson(
    "https://graph.microsoft.com/v1.0/me/calendars?$select=id,name,hexColor,isDefaultCalendar,canEdit&$top=100",
    accessToken,
  );
  return (data.value ?? []).map((c: { id: string; name?: string; hexColor?: string; isDefaultCalendar?: boolean; canEdit?: boolean }) => ({
    id: c.id,
    name: c.name ?? "Calendar",
    color: c.hexColor || null,
    primary: Boolean(c.isDefaultCalendar),
    canWrite: Boolean(c.canEdit),
  }));
}

async function graphEvents(accessToken: string, calendarId: string, from: Date, to: Date, timezone: string) {
  const events: RemoteEvent[] = [];
  const params = new URLSearchParams({
    startDateTime: from.toISOString(),
    endDateTime: to.toISOString(),
    $top: "250",
    $select: "id,subject,bodyPreview,location,start,end,isAllDay,isCancelled,showAs,sensitivity",
  });
  // calendarView expands recurring events into their occurrences
  let url: string | undefined =
    `https://graph.microsoft.com/v1.0/me/calendars/${encodeURIComponent(calendarId)}/calendarView?${params}`;
  while (url && events.length < MAX_EVENTS) {
    const data = await getJson(url, accessToken, { Prefer: 'outlook.timezone="UTC"' });
    for (const item of data.value ?? []) {
      const event = fromGraphEvent(item, timezone);
      if (event) events.push(event);
    }
    url = data["@odata.nextLink"];
  }
  return events;
}

export function listCalendars(provider: Provider, accessToken: string) {
  return provider === "google" ? googleCalendars(accessToken) : graphCalendars(accessToken);
}

export function listEvents(provider: Provider, accessToken: string, calendarId: string, from: Date, to: Date, timezone: string) {
  return provider === "google"
    ? googleEvents(accessToken, calendarId, from, to, timezone)
    : graphEvents(accessToken, calendarId, from, to, timezone);
}

// ---------------------------------------------------------------------------
// Adding Famfare events to a parent's calendar
// ---------------------------------------------------------------------------

export type OutgoingEvent = {
  title: string;
  description: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
};

// Providers require an end; a timed event without one gets an hour
const DEFAULT_LENGTH_MS = 60 * 60 * 1000;

function timedEnd(event: OutgoingEvent) {
  return event.ends_at ?? new Date(Date.parse(event.starts_at) + DEFAULT_LENGTH_MS).toISOString();
}

// All-day events go out as dates in the family's timezone (end exclusive)
function allDayDates(event: OutgoingEvent, timezone: string) {
  const start = localDate(event.starts_at, timezone);
  const end = event.ends_at ? localDate(event.ends_at, timezone) : addDays(start, 1);
  return { start, end: end > start ? end : addDays(start, 1) };
}

export function googleEventBody(event: OutgoingEvent, timezone: string) {
  const base = {
    summary: event.title,
    description: event.description ?? undefined,
    location: event.location ?? undefined,
  };
  if (event.all_day) {
    const { start, end } = allDayDates(event, timezone);
    return { ...base, start: { date: start }, end: { date: end } };
  }
  return { ...base, start: { dateTime: event.starts_at }, end: { dateTime: timedEnd(event) } };
}

export function graphEventBody(event: OutgoingEvent, timezone: string) {
  const base = {
    subject: event.title,
    body: { contentType: "text", content: event.description ?? "" },
    location: event.location ? { displayName: event.location } : undefined,
  };
  if (event.all_day) {
    // Graph wants all-day events as midnight-to-midnight in one zone
    const { start, end } = allDayDates(event, timezone);
    return {
      ...base,
      isAllDay: true,
      start: { dateTime: `${start}T00:00:00`, timeZone: "UTC" },
      end: { dateTime: `${end}T00:00:00`, timeZone: "UTC" },
    };
  }
  const utc = (iso: string) => new Date(iso).toISOString().slice(0, 19);
  return {
    ...base,
    isAllDay: false,
    start: { dateTime: utc(event.starts_at), timeZone: "UTC" },
    end: { dateTime: utc(timedEnd(event)), timeZone: "UTC" },
  };
}

// Returns the provider's id for the new event
export async function createRemoteEvent(
  provider: Provider,
  accessToken: string,
  calendarId: string,
  event: OutgoingEvent,
  timezone: string,
): Promise<string> {
  const id = encodeURIComponent(calendarId);
  const created =
    provider === "google"
      ? await request(`https://www.googleapis.com/calendar/v3/calendars/${id}/events`, accessToken, {
          method: "POST",
          body: googleEventBody(event, timezone),
        })
      : await request(`https://graph.microsoft.com/v1.0/me/calendars/${id}/events`, accessToken, {
          method: "POST",
          body: graphEventBody(event, timezone),
        });
  if (typeof created?.id !== "string") throw new CalendarApiError("Calendar didn't return the new event", 502);
  return created.id;
}

// Already gone (404/410) counts as deleted
export async function deleteRemoteEvent(provider: Provider, accessToken: string, calendarId: string, eventId: string) {
  const url =
    provider === "google"
      ? `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`
      : `https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(eventId)}`;
  try {
    await request(url, accessToken, { method: "DELETE" });
  } catch (error) {
    if (error instanceof CalendarApiError && (error.status === 404 || error.status === 410)) return;
    throw error;
  }
}

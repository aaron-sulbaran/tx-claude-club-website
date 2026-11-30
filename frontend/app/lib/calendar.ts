// ============================================================
// Google Calendar API Integration
// Fetches events from /api/events (which reads Google on the server, see
// google-server.ts); parsing lives in event-parser.ts and runs here in the
// browser so times show in the visitor's time zone.
// ============================================================

import { parseGoogleEvent, type CalendarEvent, type GoogleCalendarEvent } from "./event-parser.ts";

export type { CalendarEvent, EventType } from "./event-parser.ts";

interface EventsRouteResponse {
  items: GoogleCalendarEvent[];
  error: string | null;
}

// ------------------------------------------------------------
// Fake event for local testing. It is added only under `next dev`
// (NODE_ENV is "development"), whatever host or IP the page is opened
// from, and never in a production build. Its description is HTML, the
// way Google Calendar stores it, and long enough to collapse.
// ------------------------------------------------------------

function mockEvents(): CalendarEvent[] {
  const start = new Date();
  start.setDate(start.getDate() + 3);
  start.setHours(18, 0, 0, 0);
  const end = new Date(start);
  end.setHours(20);

  return [
    parseGoogleEvent({
      id: "dev-mock-event",
      summary: "[FAKE] Test Event (dev only)",
      location: "Nowhere, this event is not real",
      start: { dateTime: start.toISOString() },
      end: { dateTime: end.toISOString() },
      colorId: "5",
      description:
        "<p><b>This is a fake event for testing.</b> It only appears on the local dev server and is not on the club calendar.</p>" +
        "<p>The description is HTML, like Google Calendar sends it: paragraphs, line breaks,<br>entities like &amp; and &quot;quotes&quot;, and a <a href=\"https://example.com\">link</a>.</p>" +
        "<ul><li>First bullet</li><li>Second bullet</li><li>Third bullet</li></ul>" +
        "<p>This paragraph is filler so the description runs long enough to collapse. " +
        "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. " +
        "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.</p>" +
        "<p>Last paragraph. If you can read this, Show more works.</p>",
    }),
  ];
}

export async function fetchCalendarEvents(): Promise<{
  events: CalendarEvent[];
  error: string | null;
}> {
  const result = await fetchGoogleEvents();
  if (process.env.NODE_ENV !== "development") return result;
  // In dev the mock shows even when the calendar can't load (e.g. no API key).
  if (result.error) console.warn("[calendar] Showing only the dev mock event:", result.error);
  const events = [...result.events, ...mockEvents()].sort((a, b) => a.date.getTime() - b.date.getTime());
  return { events, error: null };
}

async function fetchGoogleEvents(): Promise<{
  events: CalendarEvent[];
  error: string | null;
}> {
  try {
    const response = await fetch("/api/events");
    const data = (await response.json()) as EventsRouteResponse;
    if (data.error) return { events: [], error: data.error };
    return { events: data.items.map(parseGoogleEvent), error: null };
  } catch (err) {
    console.error("Failed to fetch calendar events:", err);
    return { events: [], error: "Failed to connect to Google Calendar. Please try again later." };
  }
}

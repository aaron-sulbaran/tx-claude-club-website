// ============================================================
// Server-only Google reads for the Events and Slides pages.
//
// The browser never calls Google. It calls /api/events and /api/slides,
// which call these functions. Each Google response is cached for five
// minutes on the server and the route responses are cached at the CDN, so
// Google sees about one request per endpoint every five minutes no matter
// how many people open the site. That keeps the club's Cloud project far
// under the Workspace API Standard tier quotas, and keeps the API key out
// of the JavaScript bundle.
//
// Raw rows and events go back to the browser unparsed: event times are
// formatted in the visitor's own time zone, which the server cannot know.
// ============================================================

import type { GoogleCalendarEvent } from "./event-parser.ts";

export const GOOGLE_CACHE_SECONDS = 300;

// Sent so an API key that still has the old txclaude.org referrer
// restriction keeps working from the server. The key is no longer public,
// so the restriction is no longer what protects it.
const SITE_REFERER = "https://txclaude.org/";

// Server-only names first. The NEXT_PUBLIC_ names are a fallback while the
// Vercel settings are renamed; only server code reads them now, so Next.js
// does not inline them into the client bundle.
function apiKey(): string | undefined {
  return process.env.GOOGLE_API_KEY ?? process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_API_KEY;
}

function calendarId(): string | undefined {
  return process.env.GOOGLE_CALENDAR_ID ?? process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_ID;
}

function slidesSheetId(): string | undefined {
  return process.env.SLIDES_SHEET_ID ?? process.env.NEXT_PUBLIC_SLIDES_SHEET_ID;
}

interface GoogleErrorBody {
  error?: { code?: number; message?: string };
}

export interface CalendarItemsResult {
  items: GoogleCalendarEvent[];
  error: string | null;
}

export interface SlideRowsResult {
  rows: string[][];
  error: string | null;
}

async function readGoogleError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as GoogleErrorBody;
    return body.error?.message || response.statusText;
  } catch {
    return response.statusText;
  }
}

export async function fetchCalendarItems(): Promise<CalendarItemsResult> {
  const key = apiKey();
  const id = calendarId();
  if (!key || !id) {
    console.error("Missing Google API key or Calendar ID");
    return { items: [], error: "Calendar configuration missing. Please check environment variables." };
  }

  // From the start of the school year (August 1), so the Past tab on the
  // events page covers the whole year, through six months ahead.
  const now = new Date();
  const schoolYearStart = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  const timeMin = new Date(schoolYearStart, 7, 1);
  const timeMax = new Date();
  timeMax.setMonth(timeMax.getMonth() + 6);

  const params = new URLSearchParams({
    key,
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "100",
  });
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}/events?${params}`;

  try {
    const response = await fetch(url, {
      headers: { Referer: SITE_REFERER },
      next: { revalidate: GOOGLE_CACHE_SECONDS },
    });
    if (!response.ok) {
      const message = await readGoogleError(response);
      console.error("Google Calendar API error:", message);
      return { items: [], error: `API Error: ${message}` };
    }
    const data = (await response.json()) as { items?: GoogleCalendarEvent[] } & GoogleErrorBody;
    if (data.error) return { items: [], error: data.error.message ?? "Unknown Google Calendar error" };
    return { items: data.items ?? [], error: null };
  } catch (err) {
    console.error("Failed to fetch calendar events:", err);
    return { items: [], error: "Failed to connect to Google Calendar. Please try again later." };
  }
}

export async function fetchSlideRows(): Promise<SlideRowsResult> {
  const key = apiKey();
  const sheetId = slidesSheetId();
  if (!key || !sheetId) {
    console.error("Missing Google API key or Slides Sheet ID");
    return { rows: [], error: "Slides configuration missing. Please check environment variables." };
  }

  // Rows from Sheet1, skipping the header row (A2:F)
  const range = encodeURIComponent("Sheet1!A2:F");
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}?key=${key}`;

  try {
    const response = await fetch(url, {
      headers: { Referer: SITE_REFERER },
      next: { revalidate: GOOGLE_CACHE_SECONDS },
    });
    if (!response.ok) {
      const message = await readGoogleError(response);
      console.error("Google Sheets API error:", message);
      return { rows: [], error: `API Error: ${message}` };
    }
    const data = (await response.json()) as { values?: string[][] } & GoogleErrorBody;
    if (data.error) return { rows: [], error: data.error.message ?? "Unknown Google Sheets error" };
    return { rows: data.values ?? [], error: null };
  } catch (err) {
    console.error("Failed to fetch slides:", err);
    return { rows: [], error: "Failed to load slides. Please try again later." };
  }
}

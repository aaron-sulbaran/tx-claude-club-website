import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { fetchCalendarItems, fetchSlideRows } from "./google-server.ts";

type FetchCall = { url: string; init: RequestInit & { next?: { revalidate?: number } } };

const realFetch = globalThis.fetch;
const ENV_NAMES = [
  "GOOGLE_API_KEY",
  "GOOGLE_CALENDAR_ID",
  "SLIDES_SHEET_ID",
  "NEXT_PUBLIC_GOOGLE_CALENDAR_API_KEY",
  "NEXT_PUBLIC_GOOGLE_CALENDAR_ID",
  "NEXT_PUBLIC_SLIDES_SHEET_ID",
];
let calls: FetchCall[] = [];

function stubFetch(status: number, body: unknown) {
  globalThis.fetch = (async (url: string, init: FetchCall["init"]) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
}

beforeEach(() => {
  calls = [];
  for (const name of ENV_NAMES) delete process.env[name];
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("calendar: reads the server-only key, caches five minutes, sends the site referer", async () => {
  process.env.GOOGLE_API_KEY = "server-key";
  process.env.GOOGLE_CALENDAR_ID = "club@group.calendar.google.com";
  stubFetch(200, { items: [{ id: "a", start: {}, end: {} }] });

  const result = await fetchCalendarItems();

  assert.equal(result.error, null);
  assert.equal(result.items.length, 1);
  assert.equal(calls.length, 1);
  const url = new URL(calls[0].url);
  assert.equal(url.host, "www.googleapis.com");
  assert.equal(url.searchParams.get("key"), "server-key");
  assert.equal(calls[0].init.next?.revalidate, 300);
  assert.deepEqual(calls[0].init.headers, { Referer: "https://txclaude.org/" });
});

test("calendar: falls back to the old NEXT_PUBLIC names during the rename", async () => {
  process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_API_KEY = "old-key";
  process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_ID = "club@group.calendar.google.com";
  stubFetch(200, { items: [] });

  await fetchCalendarItems();

  assert.equal(new URL(calls[0].url).searchParams.get("key"), "old-key");
});

test("calendar: missing config returns an error without calling Google", async () => {
  stubFetch(200, {});
  const result = await fetchCalendarItems();
  assert.match(result.error ?? "", /configuration missing/);
  assert.equal(calls.length, 0);
});

test("calendar: a Google quota error comes back as the page's error message", async () => {
  process.env.GOOGLE_API_KEY = "k";
  process.env.GOOGLE_CALENDAR_ID = "c";
  stubFetch(429, { error: { code: 429, message: "Quota exceeded" } });

  const result = await fetchCalendarItems();

  assert.equal(result.error, "API Error: Quota exceeded");
  assert.deepEqual(result.items, []);
});

test("slides: returns raw rows from the sheet with the same cache window", async () => {
  process.env.GOOGLE_API_KEY = "k";
  process.env.SLIDES_SHEET_ID = "sheet123";
  stubFetch(200, { values: [["GM 1", "2026-09-01", "https://x"]] });

  const result = await fetchSlideRows();

  assert.equal(result.error, null);
  assert.deepEqual(result.rows, [["GM 1", "2026-09-01", "https://x"]]);
  assert.match(calls[0].url, /^https:\/\/sheets\.googleapis\.com\/v4\/spreadsheets\/sheet123\/values\//);
  assert.equal(calls[0].init.next?.revalidate, 300);
});

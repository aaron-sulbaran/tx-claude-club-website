import { NextResponse } from "next/server";
import { GOOGLE_CACHE_SECONDS, fetchCalendarItems } from "../../lib/google-server.ts";

// Cached for five minutes on the server and at the CDN, so Google sees one
// request per window however many visitors open the Events page.
export const revalidate = 300;

export async function GET() {
  const result = await fetchCalendarItems();
  return NextResponse.json(result, {
    status: result.error ? 502 : 200,
    headers: result.error
      ? { "Cache-Control": "no-store" }
      : { "Cache-Control": `public, s-maxage=${GOOGLE_CACHE_SECONDS}, stale-while-revalidate=${GOOGLE_CACHE_SECONDS * 12}` },
  });
}

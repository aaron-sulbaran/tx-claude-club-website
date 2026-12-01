// ============================================================
// Google Sheets API integration: the meeting slides library
// ============================================================
// Sheet columns: Title | Date | Link | Description | Topic | Tags
// The sheet's "Topic" column holds the meeting type (GM, Mini Demo). The
// optional "Tags" column holds subject tags, comma separated (MCP, Claude
// Code); the Slides filter offers a Topic section once any deck has one.
// ============================================================

export interface SlideEntry {
  id: string;
  title: string;
  date: Date;
  url: string;
  description: string;
  meetingType: string;
  topics: string[];
}

// Rows come from /api/slides, which reads the sheet on the server (see
// google-server.ts) and caches it, so the API key never reaches the browser.
interface SlidesRouteResponse {
  rows: string[][];
  error: string | null;
}

function extractPresentationId(url: string): string | null {
  // Match Google Slides/Docs/Drive URLs to extract the file ID
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}

export function getThumbnailUrl(url: string): string | null {
  // Only generate thumbnails for Google Slides URLs
  if (!url.includes("docs.google.com/presentation")) return null;
  const id = extractPresentationId(url);
  if (!id) return null;
  // Export the first slide as PNG; this works reliably for publicly shared presentations
  return `https://docs.google.com/presentation/d/${id}/export/png`;
}

function parseRow(row: string[], index: number): SlideEntry | null {
  const [title, date, url, description, meetingType, tags] = row;

  if (!title || !date || !url) return null;

  const parsed = new Date(date);
  if (isNaN(parsed.getTime())) return null;

  return {
    id: `slide-${index}`,
    title: title.trim(),
    date: parsed,
    url: url.trim(),
    description: (description || "").trim(),
    meetingType: (meetingType || "").trim(),
    topics: (tags || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
  };
}

export async function fetchSlides(): Promise<{
  slides: SlideEntry[];
  error: string | null;
}> {
  try {
    const response = await fetch("/api/slides");
    const data = (await response.json()) as SlidesRouteResponse;
    if (data.error) return { slides: [], error: data.error };

    const slides = data.rows
      .map((row, i) => parseRow(row, i))
      .filter((entry): entry is SlideEntry => entry !== null)
      .sort((a, b) => b.date.getTime() - a.date.getTime()); // Newest first

    return { slides, error: null };
  } catch (err) {
    console.error("Failed to fetch slides:", err);
    return { slides: [], error: "Failed to load slides. Please try again later." };
  }
}

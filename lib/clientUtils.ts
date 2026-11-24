/**
 * Shared client utilities for safe JSON parsing, UTC date formatting, and error extraction.
 */

export async function parseSafeResponse<T = Record<string, unknown>>(
  res: Response,
  stageName: string
): Promise<T> {
  const text = await res.text();

  try {
    return JSON.parse(text) as T;
  } catch {
    console.error(
      `Non-JSON response received during ${stageName} (Status ${res.status}):`,
      text.slice(0, 300)
    );
    if (text.includes("<html") || res.status === 504 || res.status === 502) {
      throw new Error(
        `The upstream AI gateway timed out (HTTP ${res.status}). Fast-track recovery failed—please try again.`
      );
    }
    throw new Error(
      `Server returned an unparseable response (${res.status}). Please check network or model availability.`
    );
  }
}

export function formatUtcDate(sqliteOrIsoDate: string): string {
  if (!sqliteOrIsoDate) return "—";
  const normalized = sqliteOrIsoDate.includes("T")
    ? sqliteOrIsoDate
    : `${sqliteOrIsoDate.replace(" ", "T")}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return sqliteOrIsoDate;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function getClientErrorMessage(err: unknown, fallback = "An unexpected error occurred."): string {
  return err instanceof Error ? err.message : fallback;
}

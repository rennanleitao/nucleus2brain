/**
 * Date grouping for tasks.
 *
 * Overdue work is split in two groups: "Ontem" (yesterday) and "Anteriores"
 * (everything before yesterday). All comparisons are done on YYYY-MM-DD
 * strings relative to today in BRT, via the @/lib/timezone helpers.
 */

import { addDaysBrt } from "@/lib/timezone";

export type DateBucket =
  | "yesterday"
  | "earlier"
  | "today"
  | "tomorrow"
  | "week"
  | "later"
  | "nodate";

/** Display order of the date groups. */
export const DATE_BUCKET_ORDER: DateBucket[] = [
  "yesterday",
  "earlier",
  "today",
  "tomorrow",
  "week",
  "later",
  "nodate",
];

export const DATE_BUCKET_LABELS: Record<DateBucket, string> = {
  yesterday: "Ontem",
  earlier: "Anteriores",
  today: "Hoje",
  tomorrow: "Amanhã",
  week: "Esta semana",
  later: "Mais tarde",
  nodate: "Sem data",
};

/**
 * Which date group a task belongs to, relative to `today` (YYYY-MM-DD, BRT).
 * Only tasks that are not completed are treated as late.
 */
export function dateBucketFor(
  dueDate: string | null | undefined,
  status: string | null | undefined,
  today: string,
): DateBucket {
  if (!dueDate) return "nodate";
  const yesterday = addDaysBrt(today, -1);
  const tomorrow = addDaysBrt(today, 1);
  const weekEnd = addDaysBrt(today, 6);
  const open = status !== "completed";
  if (open && dueDate === yesterday) return "yesterday";
  if (open && dueDate < yesterday) return "earlier";
  if (dueDate === today) return "today";
  if (dueDate === tomorrow) return "tomorrow";
  if (dueDate <= weekEnd) return "week";
  return "later";
}

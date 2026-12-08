import { supabase } from "@/integrations/supabase/client";
import { getBrtToday } from "@/lib/timezone";

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Formats YYYY-MM-DD as DD/MM/YYYY. */
export function formatBrDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** HTML block appended to the linked note when a task is completed. Comment is optional. */
export function buildCompletionNoteBlock(title: string, date: string, comment?: string | null) {
  const c = comment?.trim();
  return `<hr/><p><strong>Concluída: ${escapeHtml(title)}</strong> — ${formatBrDate(date)}</p>` +
    (c ? `<p>${escapeHtml(c).replace(/\n/g, "<br/>")}</p>` : "");
}

/** Space timeline entry for a completion, or null when there is no Space. */
export function buildCompletionTimelineEntry(
  task: { title: string; space_id?: string | null },
  date: string,
  comment?: string | null,
) {
  if (!task.space_id) return null;
  return {
    space_id: task.space_id,
    theme: "Timeline de fatos",
    title: `Concluída: ${task.title}`,
    content: comment?.trim() || null,
    entry_date: date,
  };
}

/**
 * Records a completed task in its linked note and in its Space timeline,
 * so every interaction stays concentrated in the Space.
 */
export async function recordTaskCompletion(
  task: { id: string; title: string; space_id?: string | null; note_id?: string | null },
  comment?: string | null,
) {
  const date = getBrtToday();
  if (task.note_id) {
    const { data: note } = await supabase.from("notes").select("content").eq("id", task.note_id).maybeSingle();
    if (note) {
      await supabase.from("notes")
        .update({ content: (note.content || "") + buildCompletionNoteBlock(task.title, date, comment) })
        .eq("id", task.note_id);
    }
  }
  const entry = buildCompletionTimelineEntry(task, date, comment);
  if (entry) {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) await supabase.from("space_context_entries").insert({ ...entry, user_id: user.id });
  }
}

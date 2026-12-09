import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Highlight from "@tiptap/extension-highlight";
import { Selection, TextSelection } from "@tiptap/pm/state";
import TextAlign from "@tiptap/extension-text-align";

// Extend the Highlight mark so it can carry a stable topic id. When a user
// marks a snippet as a "topic", we attach `data-topic="topic-…"` (also
// mirrored to `id`) so the date/topic sidebar can list and jump to it.
const TopicHighlight = Highlight.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      dataTopic: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute("data-topic"),
        renderHTML: (attrs: { dataTopic?: string | null }) =>
          attrs.dataTopic ? { "data-topic": attrs.dataTopic, id: attrs.dataTopic } : {},
      },
      dataTopicLabel: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute("data-topic-label"),
        renderHTML: (attrs: { dataTopicLabel?: string | null }) =>
          attrs.dataTopicLabel ? { "data-topic-label": attrs.dataTopicLabel } : {},
      },
    };
  },
});
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Image from "@tiptap/extension-image";
import Mention from "@tiptap/extension-mention";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableCell } from "@tiptap/extension-table-cell";
import { Details, DetailsSummary, DetailsContent } from "@tiptap/extension-details";
import { useEffect, useImperativeHandle, forwardRef, useCallback, useRef, useState } from "react";
import { TagBubbleMenu } from "@/components/TagBubbleMenu";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Bold, Italic, Strikethrough, Heading1, Heading2, Heading3,
  List, ListOrdered, CheckSquare, Minus, Highlighter, Quote, Undo, Redo, ImageIcon, Code, FilePlus,
  Table as TableIcon, Link2, ChevronRight, Paperclip,
} from "lucide-react";
import { TableFiltersPanel } from "@/components/editor/TableFiltersPanel";
import { Iframe } from "@/components/editor/IframeExtension";
import { getGoogleEmbedUrl } from "@/components/editor/googleDocsEmbed";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { createNoteMentionSuggestion } from "@/components/editor/NoteMention";
import { DateHeading } from "@/components/editor/DateHeadingExtension";
import { Participants } from "@/components/editor/ParticipantsExtension";
import { buildDateEntryHtml, entryIdForDate, extractDateFromLabel, parseFlexibleDate, reorderNoteEntries } from "@/lib/noteEntries";
import { promptDialog } from "@/components/ui/dialog-service";

interface RichTextEditorProps {
  content: string;
  onChange: (html: string) => void;
  placeholder?: string;
  editable?: boolean;
  className?: string;
  onTagsDetected?: (tags: string[]) => void;
  noteId?: string | null;
  existingTags?: string[];
  onTaskItemClick?: (taskTitle: string) => void;
  spaceId?: string | null;
  onTaskCreated?: () => void;
  allNotes?: { id: string; title: string }[];
  onNoteLinkClick?: (noteId: string) => void;
  onCreateSubNote?: (title: string) => void;
  onLinkNote?: () => void;
  onSelectionChange?: (hasSelection: boolean) => void;
  onSnippetMoved?: () => void;
  toolbarExtra?: React.ReactNode;
}

export interface RichTextEditorHandle {
  processTaskPatterns: () => string[];
  insertNoteMention: (note: { id: string; title: string }) => void;
  isEmpty: () => boolean;
  getSelectionText: () => string;
  getDocText: () => string;
  getHtml: () => string;
  insertHtml: (html: string) => void;
  appendHtmlAtEnd: (html: string) => void;

  replaceSelectionWithHtml: (html: string) => void;
  setHtml: (html: string) => void;
  insertDateEntry: (date: string) => void;
  scrollToEntry: (date: string) => void;
  removeTopic: (topicId: string) => void;
}

export const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(function RichTextEditor({
  content, onChange, placeholder = "Comece a escrever...", editable = true, className = "", onTagsDetected, noteId = null, existingTags = [], onTaskItemClick, spaceId = null, onTaskCreated,
  allNotes = [], onNoteLinkClick, onCreateSubNote, onLinkNote, onSelectionChange, toolbarExtra, onSnippetMoved,
}, ref) {
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const lastEmittedHtmlRef = useRef(content);
  const [embedPrompt, setEmbedPrompt] = useState<{ embedUrl: string; type: string; originalUrl: string } | null>(null);

  // Keep refs for the latest values so the suggestion closure always sees fresh data
  const allNotesRef = useRef(allNotes);
  const onCreateSubNoteRef = useRef(onCreateSubNote);
  allNotesRef.current = allNotes;
  onCreateSubNoteRef.current = onCreateSubNote;

  const handleImageUpload = useCallback(async (file: File) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { toast.error("Faça login para enviar imagens"); return; }
      const path = `${user.id}/notes/${Date.now()}_${file.name}`;
      const { error: uploadError } = await supabase.storage.from("attachments").upload(path, file);
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("attachments").getPublicUrl(path);
      editorRef.current?.chain().focus().setImage({ src: data.publicUrl, alt: file.name }).run();
    } catch (err: any) {
      toast.error("Erro ao enviar imagem: " + err.message);
    }
  }, []);

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleFileUpload = useCallback(async (file: File) => {
    try {
      if (file.type.startsWith("image/")) {
        return handleImageUpload(file);
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { toast.error("Faça login para enviar arquivos"); return; }
      const toastId = toast.loading(`Enviando ${file.name}...`);
      const path = `${user.id}/notes/${Date.now()}_${file.name}`;
      const { error: uploadError } = await supabase.storage.from("attachments").upload(path, file, {
        contentType: file.type || "application/octet-stream",
      });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("attachments").getPublicUrl(path);
      const safeName = file.name.replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const html = `<p><a href="${data.publicUrl}" target="_blank" rel="noopener noreferrer" download="${safeName}" data-attachment="true" class="note-attachment">📎 ${safeName} <span class="text-xs text-muted-foreground">(${formatBytes(file.size)})</span></a></p>`;
      editorRef.current?.chain().focus().insertContent(html).run();
      toast.success("Arquivo anexado", { id: toastId });
    } catch (err: any) {
      toast.error("Erro ao enviar arquivo: " + err.message);
    }
  }, [handleImageUpload]);

  // Stable suggestion config – created once
  const suggestionRef = useRef(
    createNoteMentionSuggestion(async () => {
      return (allNotesRef.current || [])
        .filter((n) => n.id !== noteId)
        .map((n) => ({ id: n.id, title: n.title }));
    })
  );

  // Which input started the latest interaction. Mouse-only fallbacks must
  // never run on touch: on iOS/Android they fight the native caret and leave
  // the editor in a state where taps stop moving the cursor.
  const lastPointerTypeRef = useRef<string>("mouse");

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        bulletList: { keepMarks: true },
        orderedList: { keepMarks: true },
        link: {
          openOnClick: false,
          autolink: true,
          HTMLAttributes: { class: "note-link", rel: "noopener noreferrer", target: "_blank" },
        },
      }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      DateHeading.configure({ levels: [1, 2, 3] }),
      Placeholder.configure({ placeholder }),
      TopicHighlight.configure({ multicolor: false }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Image.configure({ inline: false, allowBase64: true }),
      Iframe,
      Participants,
      Table.configure({ resizable: false, HTMLAttributes: { class: "note-table" } }),
      TableRow,
      TableHeader,
      TableCell,
      Details.configure({
        persist: true,
        HTMLAttributes: { class: "note-toggle" },
      }),
      DetailsSummary,
      DetailsContent,
      Mention.configure({
        HTMLAttributes: {
          class: "mention-note",
        },
        suggestion: suggestionRef.current,
        renderText: ({ node }) => `@${node.attrs.label}`,
        renderHTML: ({ node }) => [
          "span",
          {
            class: "mention-note",
            "data-note-id": node.attrs.id,
            "data-mention": "",
          },
          `📄 ${node.attrs.label}`,
        ],
      }),
    ],
    content,
    editable,
    onUpdate: ({ editor }) => {
      // Sync data-entry-date attribute with the heading's edited text so the
      // date sidebar reflects manual changes to a date heading.
      try {
        const updates: { pos: number; attrs: Record<string, unknown> }[] = [];
        editor.state.doc.descendants((node, pos) => {
          if (node.type.name !== "heading") return;
          const current = node.attrs.dataEntryDate as string | null;
          if (!current) return;
          const next = extractDateFromLabel(node.textContent);
          if (next && next !== current) {
            updates.push({ pos, attrs: { ...node.attrs, dataEntryDate: next } });
          }
        });
        if (updates.length > 0) {
          const { tr, selection } = editor.state;
          updates.forEach((u) => tr.setNodeMarkup(u.pos, undefined, u.attrs));
          tr.setSelection(selection);
          tr.setMeta("addToHistory", false);
          editor.view.dispatch(tr);
          return; // second onUpdate from dispatch will emit the final HTML
        }
      } catch { /* noop */ }

      const html = editor.getHTML();
      lastEmittedHtmlRef.current = html;
      onChange(html);

      const text = editor.getText();

      if (onTagsDetected) {
        const tagMatches = text.match(/#(\w[\w-]*)(?=[\s,.;:!?\n])/g);
        const tags = tagMatches ? [...new Set(tagMatches.map(t => t.slice(1)))] : [];
        onTagsDetected(tags);
      }
    },
    onSelectionUpdate: ({ editor }) => {
      if (onSelectionChange) {
        const { from, to } = editor.state.selection;
        onSelectionChange(from !== to);
      }
    },
    editorProps: {
      attributes: {
        class: "notes-editor focus:outline-none min-h-[240px] px-4 py-5 sm:px-6 sm:py-8 md:px-10 md:py-10",
      },

      // Click-and-drag text selection fallback: some node views / list
      // structures swallow the native drag, leaving the selection collapsed.
      handleDOMEvents: {
        pointerdown: (_view, event) => {
          lastPointerTypeRef.current = (event as PointerEvent).pointerType || "mouse";
          return false;
        },
        touchstart: () => {
          lastPointerTypeRef.current = "touch";
          return false;
        },
        mousedown: (view, event) => {
          const mouseEvent = event as MouseEvent;
          // Touch devices emit a synthetic mousedown after the tap; let the
          // native mobile caret placement work untouched.
          if (lastPointerTypeRef.current !== "mouse") return false;
          if (mouseEvent.button !== 0 || mouseEvent.shiftKey) return false;
          const target = mouseEvent.target as HTMLElement | null;
          if (target?.closest("button, input, textarea, select, [draggable='true']")) return false;
          const startHit = view.posAtCoords({ left: mouseEvent.clientX, top: mouseEvent.clientY });
          if (!startHit) return false;
          const startPos = startHit.pos;
          let moved = false;

          const onMove = (moveEvent: MouseEvent) => {
            if (Math.abs(moveEvent.clientX - mouseEvent.clientX) < 4 && Math.abs(moveEvent.clientY - mouseEvent.clientY) < 4) return;
            moved = true;
            const hit = view.posAtCoords({ left: moveEvent.clientX, top: moveEvent.clientY });
            if (!hit || hit.pos === startPos) return;
            const current = view.state.selection;
            if (current.anchor === startPos && current.head === hit.pos) return;
            try {
              const selection = TextSelection.create(view.state.doc, startPos, hit.pos);
              view.dispatch(view.state.tr.setSelection(selection).setMeta("addToHistory", false));
            } catch {
              /* position not selectable */
            }
          };

          const onUp = () => {
            document.removeEventListener("mousemove", onMove);
            document.removeEventListener("mouseup", onUp);
            if (moved && !view.hasFocus()) view.focus();
          };

          document.addEventListener("mousemove", onMove);
          document.addEventListener("mouseup", onUp);
          return false;
        },
      },

      handlePaste: (_view, event) => {
        const text = event.clipboardData?.getData("text/plain")?.trim();
        if (text) {
          const embed = getGoogleEmbedUrl(text);
          if (embed) {
            event.preventDefault();
            setEmbedPrompt({ ...embed, originalUrl: text });
            return true;
          }
        }
        const items = event.clipboardData?.items;
        if (!items) return false;
        for (const item of Array.from(items)) {
          if (item.type.startsWith("image/")) {
            event.preventDefault();
            const file = item.getAsFile();
            if (file) handleImageUpload(file);
            return true;
          }
        }
        const files = event.clipboardData?.files;
        if (files && files.length > 0) {
          event.preventDefault();
          for (const file of Array.from(files)) handleFileUpload(file);
          return true;
        }
        return false;
      },
      handleDrop: (_view, event) => {
        const files = event.dataTransfer?.files;
        if (!files?.length) return false;
        event.preventDefault();
        for (const file of Array.from(files)) handleFileUpload(file);
        return true;
      },
      handleKeyDown: (view, event) => {
        // Shift + arrows must extend the selection even when the browser
        // fails to move the head across list items, headings or atom nodes.
        if (
          ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key) &&
          event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey
        ) {
          const initial = view.state.selection;
          const anchor = initial.anchor;
          const head = initial.head;
          const vertical = event.key === "ArrowUp" || event.key === "ArrowDown";
          const direction = event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 1;
          let headCoords: { left: number; top: number; bottom: number } | null = null;
          if (vertical) {
            try {
              headCoords = view.coordsAtPos(head);
            } catch {
              headCoords = null;
            }
          }

          requestAnimationFrame(() => {
            if (view.isDestroyed || !view.hasFocus()) return;
            const current = view.state.selection;
            if (current.head !== head || current.anchor !== anchor) return;

            let nextHead: number | null = null;
            if (vertical && headCoords) {
              const lineHeight = Math.max(18, headCoords.bottom - headCoords.top);
              for (let step = 1; step <= 5; step += 1) {
                const y = direction < 0
                  ? headCoords.top - lineHeight * step
                  : headCoords.bottom + lineHeight * step;
                const hit = view.posAtCoords({ left: headCoords.left, top: y });
                if (!hit || hit.pos === head) continue;
                nextHead = hit.pos;
                break;
              }
            } else if (!vertical) {
              nextHead = Math.max(0, Math.min(head + direction, view.state.doc.content.size));
            }

            if (nextHead === null || nextHead === head) {
              const found = Selection.findFrom(view.state.doc.resolve(head), direction, true);
              if (!found) return;
              nextHead = found.head;
            }
            if (nextHead === head) return;
            const selection = TextSelection.create(view.state.doc, anchor, nextHead);
            view.dispatch(view.state.tr.setSelection(selection).scrollIntoView().setMeta("addToHistory", false));
          });
          return false;
        }

        // Keep all four arrow keys reliable around nested lists, atom node
        // views and date headings. The browser gets the first chance to move
        // the caret; only when it remains stuck do we place it ourselves.
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key) && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey) {

          const initialSelection = view.state.selection;
          if (initialSelection.empty) {
            const initialAnchor = initialSelection.anchor;
            const vertical = event.key === "ArrowUp" || event.key === "ArrowDown";
            const direction = event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 1;
            let caretCoords: { left: number; top: number; bottom: number } | null = null;
            if (vertical) {
              try {
                caretCoords = view.coordsAtPos(initialAnchor);
              } catch {
                caretCoords = null;
              }
            }

            requestAnimationFrame(() => {
              if (view.isDestroyed || !view.hasFocus()) return;
              const current = view.state.selection;
              if (!current.empty || current.anchor !== initialAnchor) return;

              let next: Selection | null = null;
              if (vertical && caretCoords) {
                const lineHeight = Math.max(18, caretCoords.bottom - caretCoords.top);
                // Probe successive lines because list indentation and block
                // margins can leave empty vertical space between caret rows.
                for (let step = 1; step <= 5; step += 1) {
                  const y = direction < 0
                    ? caretCoords.top - lineHeight * step
                    : caretCoords.bottom + lineHeight * step;
                  const hit = view.posAtCoords({ left: caretCoords.left, top: y });
                  if (!hit || hit.pos === initialAnchor) continue;
                  next = TextSelection.near(view.state.doc.resolve(hit.pos), direction);
                  if (next.anchor !== initialAnchor) break;
                  next = null;
                }
              } else if (!vertical) {
                const target = Math.max(0, Math.min(initialAnchor + direction, view.state.doc.content.size));
                next = TextSelection.near(view.state.doc.resolve(target), direction);
              }

              // Final structural fallback crosses the current list item,
              // heading or atom block when coordinate lookup has no result.
              if (!next || next.anchor === initialAnchor) {
                const resolved = view.state.doc.resolve(initialAnchor);
                next = Selection.findFrom(resolved, direction, true);
              }
              if (!next || next.anchor === initialAnchor) return;
              view.dispatch(view.state.tr.setSelection(next).scrollIntoView().setMeta("addToHistory", false));
            });
          }
          return false;
        }

        if (event.key !== "Enter" || event.shiftKey || event.isComposing) return false;
        const { $from, empty } = view.state.selection;
        if (!empty) return false;

        // Date headings are section markers. Pressing Enter from one should
        // create a normal paragraph below it, not another draggable heading
        // with the same date attribute (which makes caret navigation feel stuck).
        if ($from.parent.type.name === "heading" && $from.parent.attrs?.dataEntryDate) {
          event.preventDefault();
          const insertAt = $from.after($from.depth);
          editorRef.current
            ?.chain()
            .focus()
            .insertContentAt(insertAt, { type: "paragraph" })
            .setTextSelection(insertAt + 1)
            .run();
          return true;
        }

        // Exit ordered/bullet/task list when current item is empty
        const editorInstance = editorRef.current;
        if (editorInstance) {
          const isEmptyItem = $from.parent.content.size === 0;
          if (isEmptyItem) {
            for (let d = $from.depth; d > 0; d--) {
              const nodeName = $from.node(d).type.name;
              if (nodeName === "listItem") {
                event.preventDefault();
                editorInstance.chain().focus().liftListItem("listItem").run();
                return true;
              }
              if (nodeName === "taskItem") {
                event.preventDefault();
                editorInstance.chain().focus().liftListItem("taskItem").run();
                return true;
              }
            }
          }
        }

        const parent = $from.parent;
        if (parent.type.name !== "paragraph") return false;
        const text = parent.textContent.trim();
        const iso = parseFlexibleDate(text);
        if (!iso) return false;
        event.preventDefault();
        const paraStart = $from.before($from.depth);
        const paraEnd = $from.after($from.depth);
        editorRef.current
          ?.chain()
          .focus()
          .deleteRange({ from: paraStart, to: paraEnd })
          .insertContentAt(paraStart, buildDateEntryHtml(iso))
          .run();
        return true;
      },
      handleClick: (view, pos, event) => {
        // Handle note mention clicks
        const target = event.target as HTMLElement;
        const mention = target.closest("[data-mention]") || (target.hasAttribute("data-mention") ? target : null);
        if (mention) {
          const mentionNoteId = mention.getAttribute("data-note-id");
          if (mentionNoteId) {
            if (mentionNoteId === "__create__") {
              const label = mention.textContent?.replace("📄 ", "").replace('Criar nota "', "").replace('"', "").trim();
              if (label && onCreateSubNoteRef.current) onCreateSubNoteRef.current(label);
            } else if (onNoteLinkClick) {
              onNoteLinkClick(mentionNoteId);
            }
            return true;
          }
        }

        // Only fire task-item link on double-click; single clicks must
        // remain free to place the caret inside the task text.
        if (onTaskItemClick && event.detail === 2) {
          const taskItem = target.closest('[data-type="taskItem"]') || target.closest('li[data-checked]');
          if (taskItem) {
            const checkbox = taskItem.querySelector('label') || taskItem.querySelector('input');
            if (checkbox && checkbox.contains(target)) return false;
            const textContent = taskItem.textContent?.trim();
            if (textContent) {
              onTaskItemClick(textContent);
              return true;
            }
          }
        }

        // Fallback for clicks that ProseMirror/Chromium occasionally fails to
        // translate into a caret position (most visible inside nested lists).
        // Run after the native click handling and never interfere with drag
        // selection or interactive node-view controls.
        if (
          lastPointerTypeRef.current === "mouse" &&
          event.detail === 1 &&
          !event.shiftKey &&
          !event.altKey &&
          !event.metaKey &&
          !event.ctrlKey &&
          !target.closest("button, input, textarea, select, [contenteditable='false']")
        ) {
          requestAnimationFrame(() => {
            if (view.isDestroyed) return;
            const current = view.state.selection;
            if (!current.empty || current.anchor === pos) return;
            const safePos = Math.max(0, Math.min(pos, view.state.doc.content.size));
            const next = TextSelection.near(view.state.doc.resolve(safePos));
            if (next.anchor === current.anchor) return;
            view.focus();
            view.dispatch(view.state.tr.setSelection(next).scrollIntoView().setMeta("addToHistory", false));
          });
        }

        return false;
      },
    },
  });

  useImperativeHandle(ref, () => ({
    getHtml: () => editor?.getHTML() ?? "",
    processTaskPatterns: () => {
      if (!editor) return [];
      const text = editor.getText();
      const taskMatches = text.match(/\(\)\s*([^\n]{2,})/g);
      if (!taskMatches) return [];

      const titles: string[] = [];
      let htmlContent = editor.getHTML();

      for (const match of taskMatches) {
        const taskTitle = match.replace(/^\(\)\s*/, "").trim();
        if (!taskTitle || taskTitle.startsWith("#")) continue;
        titles.push(taskTitle);

        htmlContent = htmlContent
          .replace(`() ${taskTitle}`, "")
          .replace(`()${taskTitle}`, "");
      }

      htmlContent = htmlContent.replace(/<p>\s*<\/p>/g, "");
      if (!htmlContent.trim()) htmlContent = "<p></p>";

      editor.commands.setContent(htmlContent);

      for (const title of titles) {
        editor
          .chain()
          .focus()
          .insertContent({
            type: "taskList",
            content: [
              {
                type: "taskItem",
                attrs: { checked: false },
                content: [{ type: "paragraph", content: [{ type: "text", text: title }] }],
              },
            ],
          })
          .run();
      }

      onChange(editor.getHTML());
      return titles;
    },
    insertNoteMention: (note: { id: string; title: string }) => {
      if (!editor) return;
      editor
        .chain()
        .focus()
        .insertContent([
          { type: "mention", attrs: { id: note.id, label: note.title } },
          { type: "text", text: " " },
        ])
        .run();
      onChange(editor.getHTML());
    },
    isEmpty: () => {
      if (!editor) return true;
      return editor.isEmpty || !editor.getText().trim();
    },
    getSelectionText: () => {
      if (!editor) return "";
      const { from, to } = editor.state.selection;
      if (from === to) return "";
      return editor.state.doc.textBetween(from, to, "\n").trim();
    },
    getDocText: () => {
      if (!editor) return "";
      return editor.getText().trim();
    },
    insertHtml: (html: string) => {
      if (!editor) return;
      editor.chain().focus("end").insertContent(html).run();
      onChange(editor.getHTML());
    },
    appendHtmlAtEnd: (html: string) => {
      if (!editor) return;
      const endPos = editor.state.doc.content.size;
      // Preserve the user's cursor/selection so they can keep typing while audio is captured.
      const { from, to } = editor.state.selection;
      editor.chain().insertContentAt(endPos, html).setTextSelection({ from, to }).run();
      onChange(editor.getHTML());
    },

    replaceSelectionWithHtml: (html: string) => {
      if (!editor) return;
      const { from, to } = editor.state.selection;
      if (from === to) {
        editor.commands.setContent(html);
      } else {
        editor.chain().focus().deleteRange({ from, to }).insertContentAt(from, html).run();
      }
      onChange(editor.getHTML());
    },
    setHtml: (html: string) => {
      if (!editor) return;
      editor.commands.setContent(html);
      onChange(editor.getHTML());
    },
    insertDateEntry: (date: string) => {
      if (!editor) return;
      editor.chain().focus("end").insertContent(buildDateEntryHtml(date)).run();
      onChange(editor.getHTML());
      // Scroll the freshly-inserted heading into view
      requestAnimationFrame(() => {
        const el = editorContainerRef.current?.querySelector<HTMLElement>(`#${CSS.escape(entryIdForDate(date))}`);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    },
    scrollToEntry: (date: string) => {
      const el = editorContainerRef.current?.querySelector<HTMLElement>(`#${CSS.escape(entryIdForDate(date))}`);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    removeTopic: (topicId: string) => {
      if (!editor) return;
      // Walk the doc, find highlight marks with this dataTopic and strip them.
      const tr = editor.state.tr;
      const markType = editor.schema.marks.highlight;
      if (!markType) return;
      let changed = false;
      editor.state.doc.descendants((node, pos) => {
        if (!node.isText) return;
        node.marks.forEach((mark) => {
          if (mark.type === markType && mark.attrs?.dataTopic === topicId) {
            tr.removeMark(pos, pos + node.nodeSize, mark);
            changed = true;
          }
        });
      });
      if (changed) {
        editor.view.dispatch(tr);
        onChange(editor.getHTML());
      }
    },
  }), [editor, onChange]);

  useEffect(() => {
    if (editor) editorRef.current = editor;
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    if (content === lastEmittedHtmlRef.current) return;
    // Don't reset content while user is actively editing — it wipes the selection
    // and prevents clicking/arrow-key cursor placement.
    if (editor.isFocused) return;
    // Also bail out when the caret lives inside the editor DOM but ProseMirror
    // hasn't flagged focus yet (happens right after a click on a list item):
    // replacing the doc there destroys the caret and the click "does nothing".
    const active = typeof document !== "undefined" ? document.activeElement : null;
    if (active && editor.view.dom.contains(active)) return;
    if (content === editor.getHTML()) return;
    editor.commands.setContent(content, { emitUpdate: false });
  }, [content, editor]);

  // Drag-and-drop reorder of date-entry sections inside the editor.
  useEffect(() => {
    if (!editor || !editable) return;
    const root = editor.view.dom as HTMLElement;
    let dragDate: string | null = null;

    const clearDraggable = () => {
      root.querySelectorAll<HTMLElement>("[data-entry-date][draggable='true']")
        .forEach((el) => el.removeAttribute("draggable"));
    };

    const markDraggable = () => {
      root.querySelectorAll<HTMLElement>("h1[data-entry-date], h2[data-entry-date], h3[data-entry-date]")
        .forEach((el) => {
          if (!el.classList.contains("note-date-draggable")) el.classList.add("note-date-draggable");
        });
    };
    markDraggable();
    let scheduled = false;
    const mo = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => { scheduled = false; markDraggable(); });
    });
    mo.observe(root, { childList: true, subtree: true });

    const findHeading = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof HTMLElement)) return null;
      return target.closest<HTMLElement>("[data-entry-date]");
    };

    const onPointerDown = (e: PointerEvent) => {
      clearDraggable();
      // Dragging date sections is a mouse gesture; draggable nodes inside a
      // contenteditable make mobile taps stop placing the caret.
      if (e.pointerType !== "mouse") return;
      const heading = findHeading(e.target);
      if (!heading) return;
      const rect = heading.getBoundingClientRect();
      // Narrow gutter so click-dragging over the heading text still selects text.
      const inDragGutter = e.clientX <= rect.left + 12;
      if (inDragGutter) heading.setAttribute("draggable", "true");
    };

    const onDragStart = (e: DragEvent) => {
      const heading = findHeading(e.target);
      if (!heading) return;
      if (heading.getAttribute("draggable") !== "true") return;
      const date = heading.getAttribute("data-entry-date");
      if (!date) return;
      dragDate = date;
      e.dataTransfer?.setData("text/x-nucleus-date", date);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
      heading.classList.add("opacity-50");
    };
    const onDragEnd = (e: DragEvent) => {
      const heading = findHeading(e.target);
      heading?.classList.remove("opacity-50");
      root.querySelectorAll(".note-date-drop-target").forEach((el) => el.classList.remove("note-date-drop-target"));
      dragDate = null;
    };
    const onDragOver = (e: DragEvent) => {
      const heading = findHeading(e.target);
      if (!heading || !dragDate) return;
      const targetDate = heading.getAttribute("data-entry-date");
      if (!targetDate || targetDate === dragDate) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      root.querySelectorAll(".note-date-drop-target").forEach((el) => el.classList.remove("note-date-drop-target"));
      heading.classList.add("note-date-drop-target");
    };
    const onDrop = (e: DragEvent) => {
      const heading = findHeading(e.target);
      const fromDate = dragDate || e.dataTransfer?.getData("text/x-nucleus-date") || null;
      root.querySelectorAll(".note-date-drop-target").forEach((el) => el.classList.remove("note-date-drop-target"));
      dragDate = null;
      if (!heading || !fromDate) return;
      const toDate = heading.getAttribute("data-entry-date");
      if (!toDate || toDate === fromDate) return;
      e.preventDefault();
      const rect = heading.getBoundingClientRect();
      const position: "before" | "after" = e.clientY > rect.top + rect.height / 2 ? "after" : "before";
      const currentHtml = editor.getHTML();
      const nextHtml = reorderNoteEntries(currentHtml, fromDate, toDate, position);
      if (nextHtml !== currentHtml) {
        editor.commands.setContent(nextHtml);
        onChange(editor.getHTML());
      }
    };

    root.addEventListener("dragstart", onDragStart);
    root.addEventListener("pointerdown", onPointerDown);
    root.addEventListener("pointerup", clearDraggable);
    root.addEventListener("dragend", onDragEnd);
    root.addEventListener("dragover", onDragOver);
    root.addEventListener("drop", onDrop);
    return () => {
      mo.disconnect();
      root.removeEventListener("dragstart", onDragStart);
      root.removeEventListener("pointerdown", onPointerDown);
      root.removeEventListener("pointerup", clearDraggable);
      root.removeEventListener("dragend", onDragEnd);
      root.removeEventListener("dragover", onDragOver);
      root.removeEventListener("drop", onDrop);
    };
  }, [editor, editable, onChange]);

  if (!editor) return null;

  const ToolbarButton = ({ onClick, active, children, title }: {
    onClick: () => void; active?: boolean; children: React.ReactNode; title: string;
  }) => (
    <Button
      type="button" variant="ghost" size="icon"
      className={`h-7 w-7 ${active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"}`}
      onClick={onClick} title={title}
    >
      {children}
    </Button>
  );

  const handleInsertSubNote = async () => {
    if (onCreateSubNote) {
      const title = await promptDialog({ title: "Nova nota", description: "Título da nova nota", placeholder: "Digite o título", required: true });
      if (title?.trim()) {
        onCreateSubNote(title.trim());
      }
    }
  };

  return (
    <div className={`border border-border rounded-lg bg-card overflow-hidden ${className}`}>
      {/* Toolbar */}
      <div className="flex items-center gap-px px-3 py-1.5 border-b border-border/50 bg-background flex-wrap">
        <ToolbarButton onClick={() => editor.chain().focus().undo().run()} title="Desfazer">
          <Undo className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().redo().run()} title="Refazer">
          <Redo className="h-3.5 w-3.5" />
        </ToolbarButton>

        <Separator orientation="vertical" className="h-4 mx-1.5 bg-border/40" />

        <ToolbarButton onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          active={editor.isActive("heading", { level: 1 })} title="Título 1">
          <Heading1 className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          active={editor.isActive("heading", { level: 2 })} title="Título 2">
          <Heading2 className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          active={editor.isActive("heading", { level: 3 })} title="Título 3">
          <Heading3 className="h-3.5 w-3.5" />
        </ToolbarButton>

        <Separator orientation="vertical" className="h-4 mx-1.5 bg-border/40" />

        <ToolbarButton onClick={() => editor.chain().focus().toggleBold().run()}
          active={editor.isActive("bold")} title="Negrito">
          <Bold className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleItalic().run()}
          active={editor.isActive("italic")} title="Itálico">
          <Italic className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleStrike().run()}
          active={editor.isActive("strike")} title="Riscado">
          <Strikethrough className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleHighlight().run()}
          active={editor.isActive("highlight")} title="Destaque">
          <Highlighter className="h-3.5 w-3.5" />
        </ToolbarButton>

        <Separator orientation="vertical" className="h-4 mx-1.5 bg-border/40" />

        <ToolbarButton onClick={() => editor.chain().focus().toggleBulletList().run()}
          active={editor.isActive("bulletList")} title="Lista">
          <List className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleOrderedList().run()}
          active={editor.isActive("orderedList")} title="Lista numerada">
          <ListOrdered className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleTaskList().run()}
          active={editor.isActive("taskList")} title="Checklist">
          <CheckSquare className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().setDetails().run()}
          active={editor.isActive("details")} title="Toggle (lista colapsável)">
          <ChevronRight className="h-3.5 w-3.5" />
        </ToolbarButton>

        <Separator orientation="vertical" className="h-4 mx-1.5 bg-border/40" />

        <ToolbarButton onClick={() => editor.chain().focus().toggleBlockquote().run()}
          active={editor.isActive("blockquote")} title="Citação">
          <Quote className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().setHorizontalRule().run()} title="Divisória">
          <Minus className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={() => {
          const input = document.createElement("input");
          input.type = "file";
          input.accept = "image/*";
          input.onchange = (e) => {
            const file = (e.target as HTMLInputElement).files?.[0];
            if (file) handleImageUpload(file);
          };
          input.click();
        }} title="Inserir imagem">
          <ImageIcon className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton onClick={() => {
          const input = document.createElement("input");
          input.type = "file";
          input.multiple = true;
          input.onchange = (e) => {
            const files = (e.target as HTMLInputElement).files;
            if (files) Array.from(files).forEach((f) => handleFileUpload(f));
          };
          input.click();
        }} title="Anexar arquivo">
          <Paperclip className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          title="Inserir tabela"
        >
          <TableIcon className="h-3.5 w-3.5" />
        </ToolbarButton>
        {onLinkNote && (
          <ToolbarButton onClick={onLinkNote} title="Vincular nota">
            <Link2 className="h-3.5 w-3.5" />
          </ToolbarButton>
        )}
        {onCreateSubNote && (
          <ToolbarButton onClick={handleInsertSubNote} title="Criar sub-nota">
            <FilePlus className="h-3.5 w-3.5" />
          </ToolbarButton>
        )}
        {toolbarExtra && (
          <>
            <Separator orientation="vertical" className="h-4 mx-1.5 bg-border/40" />
            {toolbarExtra}
          </>
        )}
      </div>


      {/* Bubble Menu for tagging selections */}
      {editable && (
        <TagBubbleMenu editor={editor} noteId={noteId} existingTags={existingTags} spaceId={spaceId} onTaskCreated={onTaskCreated} onSnippetMoved={onSnippetMoved} />
      )}

      {/* Editor */}
      <div ref={editorContainerRef} className="relative">
        <EditorContent editor={editor} />
        {/* Filtros sobrepostos a cada tabela da nota */}
        <TableFiltersPanel editor={editor} containerRef={editorContainerRef} />
      </div>

      {/* Google Docs Embed Prompt */}
      <AlertDialog open={!!embedPrompt} onOpenChange={(open) => !open && setEmbedPrompt(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Embedar {embedPrompt?.type}?</AlertDialogTitle>
            <AlertDialogDescription>
              Deseja incorporar este documento diretamente na nota ou inserir como link?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => {
              if (embedPrompt && editor) {
                editor.chain().focus().insertContent(`<p><a href="${embedPrompt.originalUrl}" target="_blank">${embedPrompt.originalUrl}</a></p>`).run();
                onChange(editor.getHTML());
              }
              setEmbedPrompt(null);
            }}>
              Inserir como link
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              if (embedPrompt && editor) {
                editor.chain().focus().insertContent({ type: "iframe", attrs: { src: embedPrompt.embedUrl, title: embedPrompt.type } }).run();
                onChange(editor.getHTML());
              }
              setEmbedPrompt(null);
            }}>
              Embedar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
});

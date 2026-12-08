import { useEffect, useMemo, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fetchNotes } from "@/lib/api";
import { FileText, ChevronDown, X } from "lucide-react";

interface Props {
  spaceId?: string;
  value: string;
  onChange: (id: string) => void;
}

/** Links one note to a task. Notes of the task's Space come first. */
export function TaskNotePicker({ spaceId, value, onChange }: Props) {
  const [notes, setNotes] = useState<{ id: string; title: string; space_id: string | null }[]>([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => { fetchNotes().then(n => setNotes(n as any)).catch(() => {}); }, []);

  const selected = notes.find(n => n.id === value);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes
      .filter(n => !q || n.title.toLowerCase().includes(q))
      .sort((a, b) => Number(b.space_id === spaceId) - Number(a.space_id === spaceId))
      .slice(0, 50);
  }, [notes, query, spaceId]);

  return (
    <div>
      <label className="field-label">Nota vinculada</label>
      <div className="flex items-center gap-1.5">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button type="button" className="field-input flex items-center gap-2 text-left">
              <FileText className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
              <span className={`flex-1 truncate ${selected ? "" : "text-muted-foreground"}`}>
                {selected ? selected.title : "Nenhuma — a conclusão fica registrada aqui"}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="p-0 w-[--radix-popover-trigger-width]" align="start">
            <input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar nota..."
              className="w-full px-3 py-2 text-xs border-b border-border bg-transparent outline-none" />
            <div className="max-h-56 overflow-y-auto">
              {list.map(n => (
                <button key={n.id} type="button" onClick={() => { onChange(n.id); setOpen(false); setQuery(""); }}
                  className={`w-full px-3 py-2 text-xs text-left hover:bg-accent truncate ${n.id === value ? "bg-accent" : ""}`}>
                  {n.title}{spaceId && n.space_id === spaceId ? <span className="text-muted-foreground"> · deste Space</span> : null}
                </button>
              ))}
              {list.length === 0 && <div className="px-3 py-2 text-xs text-muted-foreground">Nenhuma nota encontrada</div>}
            </div>
          </PopoverContent>
        </Popover>
        {value && (
          <button type="button" aria-label="Remover nota" onClick={() => onChange("")}
            className="h-8 w-8 flex items-center justify-center rounded-md text-muted-foreground hover:bg-muted">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

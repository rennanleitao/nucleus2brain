import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FolderOpen, FileText, CheckSquare, ArrowUpRight, PenLine, Plus, History, BookOpen, Search } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CreateTaskDialog } from "@/components/CreateTaskDialog";
import { fetchSpaces, fetchNotes, fetchTasks } from "@/lib/api";
import { getBrtToday } from "@/lib/timezone";
import { toast } from "sonner";

const quickBtn =
  "relative z-10 inline-flex items-center gap-1.5 rounded-full bg-foreground text-background px-3.5 h-9 text-xs font-medium shadow-sm hover:opacity-90 active:scale-95 transition";

function greeting() {
  const h = Number(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hour12: false }));
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

export default function Home() {
  const navigate = useNavigate();
  const [taskOpen, setTaskOpen] = useState(false);
  const [diaryPickOpen, setDiaryPickOpen] = useState(false);
  const [diarySearch, setDiarySearch] = useState("");
  const qc = useQueryClient();
  const { data: diaryNoteId } = useQuery({
    queryKey: ["diary-note-id"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase.from("profiles").select("diary_note_id").eq("user_id", user.id).maybeSingle();
      return (data as any)?.diary_note_id ?? null;
    },
  });
  const saveDiary = async (id: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from("profiles").update({ diary_note_id: id } as any).eq("user_id", user.id);
    if (error) { toast.error("Não consegui salvar o Diário"); return; }
    qc.setQueryData(["diary-note-id"], id);
    setDiaryPickOpen(false);
    navigate(`/notes?note=${id}`);
  };
  const openDiary = () => {
    const exists = diaryNoteId && (notes as any[]).some(n => n.id === diaryNoteId);
    if (exists) { navigate(`/notes?note=${diaryNoteId}`); return; }
    const guess = (notes as any[]).find(n => /di[aá]rio|not[ií]cia/i.test(n.title || ""));
    if (guess) { saveDiary(guess.id); toast.success(`Diário associado a "${guess.title}"`); return; }
    setDiaryPickOpen(true);
  };
  const { data: spaces = [] } = useQuery({ queryKey: ["spaces"], queryFn: fetchSpaces });
  const { data: notes = [] } = useQuery({ queryKey: ["notes"], queryFn: fetchNotes });
  const { data: tasks = [], refetch: refetchTasks } = useQuery({ queryKey: ["tasks"], queryFn: fetchTasks });

  const today = getBrtToday();
  const openTasks = (tasks as any[]).filter(t => t.status !== "completed" && t.status !== "cancelled");
  const todayCount = openTasks.filter(t => t.due_date && t.due_date <= today).length;
  const lastNote = (notes as any[])[0];
  const dateLabel = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "numeric", month: "long" });

  const cards = [
    {
      key: "tasks", to: "/tasks", title: "Tasks", icon: CheckSquare,
      stat: String(todayCount), statLabel: todayCount === 1 ? "para hoje" : "para hoje",
      detail: `${openTasks.length} em aberto`,
    },
    {
      key: "notes", to: "/notes", title: "Notas", icon: FileText,
      stat: String(notes.length), statLabel: "notas",
      detail: lastNote ? `Última: ${lastNote.title}` : "Nenhuma nota ainda",
    },
    {
      key: "spaces", to: "/spaces", title: "Spaces", icon: FolderOpen,
      stat: String(spaces.length), statLabel: "spaces",
      detail: "Clientes, projetos e pessoas",
    },
  ];

  return (
    <div className="min-h-[calc(100vh-3.5rem)] px-4 sm:px-8 py-8 sm:py-14">
      <div className="mx-auto w-full max-w-5xl">
        <header className="mb-8 sm:mb-12">
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground first-letter:uppercase">{dateLabel}</p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-semibold tracking-tight">{greeting()}.</h1>
          <p className="mt-1 text-sm text-muted-foreground">Por onde você quer começar?</p>
        </header>

        <div className="grid gap-3 sm:gap-5 md:grid-cols-3">
          {cards.map(({ key, to, title, icon: Icon, stat, statLabel, detail }) => (
            <div
              key={key}
              className="group relative flex flex-col overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-b from-card to-muted/40 p-5 sm:p-7 min-h-[176px] md:min-h-[300px] shadow-[0_1px_2px_hsl(var(--foreground)/0.04)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-20px_hsl(var(--foreground)/0.25)] hover:border-foreground/20"
            >
              <Link to={to} aria-label={title} className="absolute inset-0 rounded-3xl" />
              <div className="flex items-start justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-background border border-border/60">
                  <Icon className="h-5 w-5 text-foreground" />
                </span>
                {key === "notes" && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <button type="button" className={quickBtn}>
                        <PenLine className="h-3.5 w-3.5" /> Anotar
                      </button>
                    </PopoverTrigger>
                    <PopoverContent align="end" className="w-56 p-1.5 rounded-xl">
                      <button onClick={() => navigate("/notes?quick=new")} className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm hover:bg-muted">
                        <Plus className="h-4 w-4 text-muted-foreground" /> Nova nota
                      </button>
                      <button
                        onClick={() => lastNote ? navigate(`/notes?note=${lastNote.id}`) : navigate("/notes?quick=new")}
                        className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm hover:bg-muted text-left"
                      >
                        <History className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                        <span className="truncate">Continuar última nota</span>
                      </button>
                      <div className="my-1 h-px bg-border/60" />
                      <button onClick={openDiary} className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm hover:bg-muted text-left">
                        <BookOpen className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                        <span className="truncate flex-1">Diário</span>
                      </button>
                      {diaryNoteId && (
                        <button onClick={() => setDiaryPickOpen(true)} className="w-full rounded-lg px-2.5 py-1.5 text-[11px] text-muted-foreground hover:bg-muted text-left">
                          Trocar nota do Diário
                        </button>
                      )}
                    </PopoverContent>
                  </Popover>
                )}
                {key === "tasks" && (
                  <button type="button" onClick={() => setTaskOpen(true)} className={quickBtn}>
                    <Plus className="h-3.5 w-3.5" /> Task rápida
                  </button>
                )}
                {key === "spaces" && (
                  <ArrowUpRight className="h-5 w-5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground" />
                )}
              </div>

              <div className="mt-auto pt-6">
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">{title}</h2>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-3xl font-semibold tabular-nums tracking-tight">{stat}</span>
                  <span className="text-sm text-muted-foreground">{statLabel}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground truncate">{detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      <CreateTaskDialog
        spaces={spaces as any}
        onCreated={() => { toast.success("Task criada"); void refetchTasks(); }}
        externalOpen={taskOpen}
        onExternalOpenChange={setTaskOpen}
        trigger={<span className="hidden" />}
      />
      <Dialog open={diaryPickOpen} onOpenChange={setDiaryPickOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader><DialogTitle>Qual nota é o seu Diário?</DialogTitle></DialogHeader>
          <div className="flex items-center gap-2 rounded-lg border border-border/60 px-3 h-10">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input autoFocus value={diarySearch} onChange={e => setDiarySearch(e.target.value)} placeholder="Buscar nota" className="flex-1 bg-transparent text-sm outline-none" />
          </div>
          <div className="max-h-72 overflow-y-auto -mx-1">
            {(notes as any[]).filter(n => (n.title || "").toLowerCase().includes(diarySearch.toLowerCase())).slice(0, 50).map(n => (
              <button key={n.id} onClick={() => saveDiary(n.id)} className={`w-full text-left rounded-lg px-3 py-2.5 text-sm hover:bg-muted truncate ${n.id === diaryNoteId ? "bg-muted" : ""}`}>
                {n.title || "Sem título"}
                <span className="ml-2 text-[11px] text-muted-foreground">{new Date(n.created_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

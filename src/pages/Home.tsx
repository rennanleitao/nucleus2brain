import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FolderOpen, FileText, CheckSquare, ArrowRight, PenLine, Plus, History } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CreateTaskDialog } from "@/components/CreateTaskDialog";
import { fetchSpaces, fetchNotes } from "@/lib/api";
import { toast } from "sonner";

const CARDS = [
  { key: "spaces", to: "/spaces", title: "Spaces", description: "Clientes, projetos e pessoas", icon: FolderOpen },
  { key: "notes", to: "/notes", title: "Notas", description: "Reuniões, ideias e registros", icon: FileText },
  { key: "tasks", to: "/tasks", title: "Tasks", description: "O que fazer hoje e depois", icon: CheckSquare },
];

const quickBtn = "flex items-center gap-1.5 rounded-full border border-border/70 bg-background px-3 h-8 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors";

export default function Home() {
  const navigate = useNavigate();
  const [taskOpen, setTaskOpen] = useState(false);
  const { data: spaces = [] } = useQuery({ queryKey: ["spaces"], queryFn: fetchSpaces });

  const openLastNote = async () => {
    try {
      const notes = await fetchNotes();
      if (!notes?.length) return navigate("/notes?quick=new");
      navigate(`/notes?note=${notes[0].id}`);
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center px-4 py-10">
      <div className="grid w-full max-w-5xl gap-4 sm:gap-6 md:grid-cols-3">
        {CARDS.map(({ key, to, title, description, icon: Icon }) => (
          <div key={key} className="group relative flex flex-col justify-between rounded-2xl border border-border/70 bg-card p-6 sm:p-8 min-h-[170px] md:min-h-[280px] transition-all hover:border-foreground/30 hover:shadow-md">
            <Link to={to} aria-label={title} className="absolute inset-0 rounded-2xl" />
            <div className="flex items-start justify-between">
              <Icon className="h-7 w-7 text-muted-foreground group-hover:text-foreground transition-colors" />
              {key === "notes" && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button type="button" className={`relative z-10 ${quickBtn}`} title="Anotação rápida">
                      <PenLine className="h-3.5 w-3.5" /> Anotar
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-52 p-1">
                    <button onClick={() => navigate("/notes?quick=new")} className="w-full flex items-center gap-2 rounded-md px-2.5 py-2 text-sm hover:bg-muted">
                      <Plus className="h-4 w-4 text-muted-foreground" /> Nova nota
                    </button>
                    <button onClick={openLastNote} className="w-full flex items-center gap-2 rounded-md px-2.5 py-2 text-sm hover:bg-muted">
                      <History className="h-4 w-4 text-muted-foreground" /> Continuar última nota
                    </button>
                  </PopoverContent>
                </Popover>
              )}
              {key === "tasks" && (
                <button type="button" onClick={() => setTaskOpen(true)} className={`relative z-10 ${quickBtn}`} title="Task rápida">
                  <Plus className="h-3.5 w-3.5" /> Task rápida
                </button>
              )}
            </div>
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{description}</p>
            </div>
            <ArrowRight className="h-4 w-4 self-end text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        ))}
      </div>
      <CreateTaskDialog
        spaces={spaces as any}
        onCreated={() => toast.success("Task criada")}
        externalOpen={taskOpen}
        onExternalOpenChange={setTaskOpen}
        trigger={<span className="hidden" />}
      />
    </div>
  );
}

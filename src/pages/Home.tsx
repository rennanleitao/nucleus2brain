import { Link } from "react-router-dom";
import { FolderOpen, FileText, CheckSquare, ArrowRight } from "lucide-react";

const CARDS = [
  { to: "/spaces", title: "Spaces", description: "Clientes, projetos e pessoas", icon: FolderOpen },
  { to: "/notes", title: "Notas", description: "Reuniões, ideias e registros", icon: FileText },
  { to: "/tasks", title: "Tasks", description: "O que fazer hoje e depois", icon: CheckSquare },
];

export default function Home() {
  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center px-4 py-10">
      <div className="grid w-full max-w-5xl gap-4 sm:gap-6 md:grid-cols-3">
        {CARDS.map(({ to, title, description, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="group flex flex-col justify-between rounded-2xl border border-border/70 bg-card p-6 sm:p-8 min-h-[160px] md:min-h-[280px] transition-all hover:border-foreground/30 hover:shadow-md"
          >
            <Icon className="h-7 w-7 text-muted-foreground group-hover:text-foreground transition-colors" />
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{description}</p>
            </div>
            <ArrowRight className="h-4 w-4 self-end text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
          </Link>
        ))}
      </div>
    </div>
  );
}

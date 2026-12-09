import { useState } from "react";
import { useLocation } from "react-router-dom";
import { Bot, X } from "lucide-react";
import Assistant from "@/pages/Assistant";

export function HelenaBubble() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  if (pathname === "/assistant") return null;

  return (
    <>
      {open && (
        <div className="fixed z-50 bottom-20 right-3 sm:right-5 w-[calc(100vw-1.5rem)] sm:w-[400px] h-[min(600px,calc(100vh-7rem))] rounded-2xl border border-border bg-background shadow-2xl overflow-hidden">
          <Assistant embedded />
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-label={open ? "Fechar Helena" : "Abrir Helena"}
        className="fixed z-50 bottom-4 right-3 sm:right-5 h-12 w-12 rounded-full bg-foreground text-background shadow-lg flex items-center justify-center hover:scale-105 transition-transform safe-bottom"
      >
        {open ? <X className="h-5 w-5" /> : <Bot className="h-5 w-5" />}
      </button>
    </>
  );
}

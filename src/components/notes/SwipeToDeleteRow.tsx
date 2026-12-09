import { ReactNode, useEffect, useRef, useState } from "react";
import { Pencil, Trash2, X } from "lucide-react";

interface Props {
  children: ReactNode;
  onDelete: () => void | Promise<void>;
  onRename?: () => void | Promise<void>;
  ariaLabel?: string;
}

const ACTION_W = 72;

/**
 * iOS-style row: swipe left reveals actions (Renomear / Excluir) that stay open
 * until tapped or dismissed. Follows the finger with resistance and snaps by
 * position or flick velocity. Desktop keeps a discreet × on hover.
 */
export function SwipeToDeleteRow({ children, onDelete, onRename, ariaLabel = "Excluir" }: Props) {
  const max = ACTION_W * (onRename ? 2 : 1);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; t: number; base: number } | null>(null);
  const last = useRef<{ x: number; t: number }>({ x: 0, t: 0 });
  const locked = useRef<"h" | "v" | null>(null);
  const isOpen = offset <= -max + 1;

  useEffect(() => {
    if (!isOpen) return;
    const close = (e: Event) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOffset(0);
    };
    document.addEventListener("touchstart", close, { passive: true });
    document.addEventListener("mousedown", close);
    return () => { document.removeEventListener("touchstart", close); document.removeEventListener("mousedown", close); };
  }, [isOpen]);

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY, t: Date.now(), base: offset };
    last.current = { x: t.clientX, t: Date.now() };
    locked.current = null;
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!start.current) return;
    const t = e.touches[0];
    const dx = t.clientX - start.current.x;
    const dy = t.clientY - start.current.y;
    if (!locked.current && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      locked.current = Math.abs(dx) > Math.abs(dy) * 1.2 ? "h" : "v";
      if (locked.current === "h") setDragging(true);
    }
    if (locked.current !== "h") return;
    let next = start.current.base + dx;
    if (next > 0) next = next * 0.2; // rubber band to the right
    if (next < -max) next = -max + (next + max) * 0.25; // rubber band past actions
    last.current = { x: t.clientX, t: Date.now() };
    setOffset(next);
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    setDragging(false);
    if (locked.current === "h" && start.current) {
      const endX = e.changedTouches[0]?.clientX ?? last.current.x;
      const dt = Math.max(1, Date.now() - start.current.t);
      const velocity = (endX - start.current.x) / dt; // px/ms
      if (velocity < -0.4) setOffset(-max);
      else if (velocity > 0.4) setOffset(0);
      else setOffset(offset < -max / 2 ? -max : 0);
    } else if (locked.current === null && offset !== 0) {
      setOffset(0);
    }
    start.current = null;
    locked.current = null;
  };

  const run = (fn?: () => void | Promise<void>) => (e: React.MouseEvent) => {
    e.stopPropagation();
    setOffset(0);
    if (fn) void fn();
  };
  const reveal = Math.min(1, Math.abs(Math.min(0, offset)) / max);

  return (
    <div ref={rootRef} className="relative overflow-hidden rounded-lg">
      <div className="absolute inset-y-0 right-0 flex" style={{ width: max, opacity: reveal }}>
        {onRename && (
          <button type="button" onClick={run(onRename)} className="flex-1 flex flex-col items-center justify-center gap-0.5 bg-muted text-foreground text-[11px] font-medium">
            <Pencil className="h-4 w-4" /> Renomear
          </button>
        )}
        <button type="button" onClick={run(onDelete)} className="flex-1 flex flex-col items-center justify-center gap-0.5 bg-destructive text-destructive-foreground text-[11px] font-medium">
          <Trash2 className="h-4 w-4" /> Excluir
        </button>
      </div>

      <div
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onClickCapture={(e) => { if (offset !== 0) { e.stopPropagation(); e.preventDefault(); setOffset(0); } }}
        style={{
          transform: `translate3d(${offset}px,0,0)`,
          transition: dragging ? "none" : "transform 320ms cubic-bezier(.22,1,.36,1)",
          touchAction: "pan-y",
        }}
        className="relative bg-background group/swipe will-change-transform"
      >
        {children}
        <button
          type="button"
          aria-label={ariaLabel}
          title={ariaLabel}
          onClick={(e) => { e.stopPropagation(); void onDelete(); }}
          className="hidden md:inline-flex absolute top-1/2 -translate-y-1/2 right-1.5 h-5 w-5 items-center justify-center rounded-full text-muted-foreground/50 hover:text-destructive hover:bg-destructive/10 opacity-0 group-hover/swipe:opacity-100 focus:opacity-100 transition-opacity"
        >
          <X className="h-3 w-3" strokeWidth={2.25} />
        </button>
      </div>
    </div>
  );
}

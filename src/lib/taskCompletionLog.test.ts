import { describe, it, expect } from "vitest";
import { buildCompletionNoteBlock, buildCompletionTimelineEntry } from "./taskCompletionLog";

describe("Registro de conclusão", () => {
  it("registra a conclusão na nota mesmo sem anotação", () => {
    const html = buildCompletionNoteBlock("Enviar proposta", "2026-12-08");
    expect(html).toContain("Concluída: Enviar proposta");
    expect(html).toContain("08/12/2026");
    expect(html).not.toContain("<p></p>");
  });
  it("inclui a anotação quando existe", () => {
    expect(buildCompletionNoteBlock("X", "2026-12-08", "Cliente aprovou")).toContain("Cliente aprovou");
  });
  it("vai para a timeline do Space", () => {
    const e = buildCompletionTimelineEntry({ title: "X", space_id: "s1" }, "2026-12-08", "ok");
    expect(e).toMatchObject({ space_id: "s1", theme: "Timeline de fatos", title: "Concluída: X", content: "ok" });
  });
  it("sem Space não cria entrada na timeline", () => {
    expect(buildCompletionTimelineEntry({ title: "X", space_id: null }, "2026-12-08")).toBeNull();
  });
});

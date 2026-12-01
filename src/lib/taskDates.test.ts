import { describe, expect, it } from "vitest";
import { DATE_BUCKET_LABELS, DATE_BUCKET_ORDER, dateBucketFor } from "./taskDates";

const TODAY = "2026-12-01";

describe("Agrupamento por data", () => {
  it("coloca o que venceu ontem no grupo Ontem", () => {
    expect(dateBucketFor("2026-11-30", "pending", TODAY)).toBe("yesterday");
  });
  it("coloca o que venceu antes de ontem no grupo Anteriores", () => {
    expect(dateBucketFor("2026-11-29", "pending", TODAY)).toBe("earlier");
    expect(dateBucketFor("2025-04-02", "pending", TODAY)).toBe("earlier");
  });
  it("não considera concluída como atrasada", () => {
    expect(dateBucketFor("2026-11-30", "completed", TODAY)).not.toBe("yesterday");
    expect(dateBucketFor("2026-11-29", "completed", TODAY)).not.toBe("earlier");
  });
  it("mantém os demais grupos de data", () => {
    expect(dateBucketFor(TODAY, "pending", TODAY)).toBe("today");
    expect(dateBucketFor("2026-12-02", "pending", TODAY)).toBe("tomorrow");
    expect(dateBucketFor("2026-12-05", "pending", TODAY)).toBe("week");
    expect(dateBucketFor("2026-12-20", "pending", TODAY)).toBe("later");
    expect(dateBucketFor(null, "pending", TODAY)).toBe("nodate");
  });
  it("mostra Ontem antes de Anteriores", () => {
    expect(DATE_BUCKET_LABELS.yesterday).toBe("Ontem");
    expect(DATE_BUCKET_LABELS.earlier).toBe("Anteriores");
    expect(DATE_BUCKET_ORDER.slice(0, 2)).toEqual(["yesterday", "earlier"]);
  });
});

import { describe, expect, it } from "vitest";
import { parseOptionalAreaId } from "./apiHelpers";

describe("parseOptionalAreaId", () => {
  it("treats a missing area as all areas", () => {
    expect(parseOptionalAreaId(null)).toEqual({ ok: true });
    expect(parseOptionalAreaId("")).toEqual({ ok: true });
    expect(parseOptionalAreaId("  ")).toEqual({ ok: true });
  });

  it("accepts a positive area id", () => {
    expect(parseOptionalAreaId("1")).toEqual({ ok: true, areaId: 1 });
    expect(parseOptionalAreaId("3")).toEqual({ ok: true, areaId: 3 });
  });

  it("rejects zero and other invalid values", () => {
    expect(parseOptionalAreaId("0")).toEqual({ ok: false });
    expect(parseOptionalAreaId("-1")).toEqual({ ok: false });
    expect(parseOptionalAreaId("mom")).toEqual({ ok: false });
    expect(parseOptionalAreaId("1.5")).toEqual({ ok: false });
  });
});

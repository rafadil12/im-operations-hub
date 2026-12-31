import { describe, expect, it } from "vitest";
import { positionsForDivision, resolvePositionAfterDivisionChange } from "./positionOptions";

const gm = { id: 1, divisionId: null };
const supervisor = { id: 2, divisionId: null };
const itStaff = { id: 3, divisionId: 10 };
const itTech = { id: 4, divisionId: 10 };
const mesStaff = { id: 5, divisionId: 20 };
const positions = [gm, supervisor, itStaff, itTech, mesStaff];

describe("positionOptions", () => {
  it("lists only positions of the selected division", () => {
    expect(positionsForDivision(positions, 10)).toEqual([itStaff, itTech]);
    expect(positionsForDivision(positions, 30)).toEqual([]);
  });

  it("lists positions without a division for Management", () => {
    expect(positionsForDivision(positions, null)).toEqual([gm, supervisor]);
  });

  it("keeps a mismatched selected position listed", () => {
    expect(positionsForDivision(positions, null, itTech.id)).toEqual([gm, supervisor, itTech]);
  });

  it("keeps a matching position and clears a mismatched one after a division change", () => {
    expect(resolvePositionAfterDivisionChange(positions, itTech.id, 10)).toBe(itTech.id);
    expect(resolvePositionAfterDivisionChange(positions, itTech.id, 20)).toBeNull();
    expect(resolvePositionAfterDivisionChange(positions, supervisor.id, 10)).toBeNull();
    expect(resolvePositionAfterDivisionChange(positions, itStaff.id, null)).toBeNull();
    expect(resolvePositionAfterDivisionChange(positions, null, 10)).toBeNull();
    expect(resolvePositionAfterDivisionChange(positions, 99, 10)).toBeNull();
  });
});

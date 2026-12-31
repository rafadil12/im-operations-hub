import { sameDivisionId } from "./reportsToOptions";

export type DivisionScopedPosition = {
  id: number;
  divisionId: number | null;
};

/** Positions without a division belong to Management (division null). */
export function positionMatchesDivision(
  position: DivisionScopedPosition,
  divisionId: number | null,
): boolean {
  return sameDivisionId(position.divisionId, divisionId);
}

/**
 * Positions offered for a division. The currently selected position stays
 * listed even when it does not match, so older records keep showing it.
 */
export function positionsForDivision<T extends DivisionScopedPosition>(
  positions: T[],
  divisionId: number | null,
  selectedPositionId: number | null = null,
): T[] {
  return positions.filter(
    (position) =>
      position.id === selectedPositionId || positionMatchesDivision(position, divisionId),
  );
}

export function resolvePositionAfterDivisionChange(
  positions: DivisionScopedPosition[],
  currentPositionId: number | null,
  divisionId: number | null,
): number | null {
  const current = positions.find((position) => position.id === currentPositionId);
  return current && positionMatchesDivision(current, divisionId) ? current.id : null;
}

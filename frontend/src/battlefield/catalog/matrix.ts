// Spec 0198 (Decision 68 C) -- the compliance matrix as the catalog reads it.
// The source is docs/phase-12/register/compliance-matrix.json; the build only
// sees frontend/, so scripts/phase12/matrix.py writes this copy beside the page
// and its --check fails when the copy differs from the source. Nothing on the
// page is typed by hand: every "meets its standard" box is a row from here.

import data from "./compliance-matrix.gen.json";

export type Meets = "yes" | "not yet";

export interface MatrixRow {
  id: string;
  /** The family's id, on an entry's row. */
  family?: string;
  meets: Meets;
  checked: string;
  tests: readonly string[];
  standard: string;
  decisions: string;
  spec: string;
  /** Why "not yet", or what the tests prove. */
  note?: string;
}

interface Matrix {
  families: readonly MatrixRow[];
  entries: readonly MatrixRow[];
}

const matrix = data as Matrix;

export const FAMILY_ROWS: ReadonlyMap<string, MatrixRow> = new Map(
  matrix.families.map((r) => [r.id, r]),
);
export const ENTRY_ROWS: ReadonlyMap<string, MatrixRow> = new Map(
  matrix.entries.map((r) => [r.id, r]),
);

/** Where the readable matrix is, for the page's links. */
export const MATRIX_DOC = "docs/phase-12/inventory/compliance-matrix.md";

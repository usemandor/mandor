import type { ChangeUnit } from './change-units.js';

/** The order the things of a change are listed in, which is how one of them is asked for. */
export function unitsInOrder(units: readonly ChangeUnit[]): ChangeUnit[] {
    return units.toSorted((one, other) => one.file.path.localeCompare(other.file.path));
}

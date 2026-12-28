import { changeUnits } from './change-units.js';
import type { ChangedFile } from './history-entry.js';
import { readHistoryEntry } from './read-history-entry.js';
import { unitsInOrder } from './units-in-order.js';

/**
 * The files of one thing of a change, told by its place in the detail of that change: the one it
 * is about, after the one it moved from. None for a place the change does not have.
 */
export async function unitFiles(root: string, id: string, at: number): Promise<ChangedFile[]> {
    const entry = await readHistoryEntry(root, id);
    const unit = entry === null ? undefined : unitsInOrder(changeUnits(entry.files))[at];

    return unit === undefined ? [] : [unit.from, unit.file].filter((file) => file !== undefined);
}

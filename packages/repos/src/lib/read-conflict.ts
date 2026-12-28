import type { ConflictPick } from '@mandor/ipc';
import { bridge } from '@mandor/shell';

import { conflictsPageStore } from './conflicts-page-store.js';

/** Which reading of each file was asked last: a slower answer to an older question is dropped. */
const asked = new Map<string, number>();

/** Reads a file with the sides picked so far and keeps it; false says it could not be read. */
export async function readConflict(
    id: string,
    picks: Record<string, ConflictPick>,
): Promise<boolean> {
    const turn = (asked.get(id) ?? 0) + 1;

    asked.set(id, turn);

    const answer = await bridge.conflict.read({ id, picks });

    if (answer.ok && asked.get(id) === turn) {
        conflictsPageStore.getState().remember(answer.value);
    }

    return answer.ok;
}

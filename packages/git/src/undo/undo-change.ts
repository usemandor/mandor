import { readHistoryEntry } from '../history/read-history-entry.js';
import { applyUndo } from './apply-undo.js';
import { planUndo, type UndoAsk } from './plan-undo.js';
import { plannedPaths } from './undo-plan.js';
import type { UndoResult } from './undo-result.js';

/**
 * Takes one change back, all of it or some of its files, by writing on top of what is there:
 * history is never rewritten. Nothing of today is written over, and either all of what was
 * asked goes back or nothing does. The caller holds the turn of the repo and saves the paths
 * answered as one new change.
 */
export async function undoChange(root: string, id: string, ask: UndoAsk): Promise<UndoResult> {
    const entry = await readHistoryEntry(root, id);

    if (entry === null) {
        return { status: 'nothing' };
    }

    const { plan, kind, blocks } = await planUndo(root, entry, ask);

    if (blocks.length > 0) {
        return { status: 'blocked', blocks };
    }

    if (plannedPaths(plan).length === 0) {
        return { status: 'nothing' };
    }

    const applied = await applyUndo(root, entry.parent ?? entry.id, plan);

    return { status: 'done', kind, ...applied };
}

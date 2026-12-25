import { stat } from 'node:fs/promises';

import { conflictFile, conflictId } from './conflict-path.js';

/** Whether a clash of this file waits for an answer. */
export async function hasConflict(root: string, path: string): Promise<boolean> {
    return stat(conflictFile(root, conflictId(path))).then(
        () => true,
        () => false,
    );
}

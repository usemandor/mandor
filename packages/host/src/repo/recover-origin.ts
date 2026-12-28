import { recoverRepo } from '@mandor/git';
import { listConflicts, removeConflict, inRepoTurn } from '@mandor/store-fs';

/**
 * Puts the repo of an origin right before anything else runs in it, in its turn. A merge left
 * open by a crash takes its records with it: they ask a person about a merge that never
 * happened, and while one waits the origin sends and brings nothing. A merge only opens over no
 * record at all, so every record of a merge found then is that merge's.
 */
export function recoverOrigin(root: string): Promise<void> {
    return inRepoTurn(root, async () => {
        const { mergeAborted } = await recoverRepo(root);

        if (!mergeAborted) {
            return;
        }

        for (const { id, record } of (await listConflicts(root)).conflicts) {
            if (record.source === 'merge') {
                await removeConflict(root, id);
            }
        }
    });
}

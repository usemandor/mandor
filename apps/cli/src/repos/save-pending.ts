import { commitChange } from './commit-change.js';
import type { KnownRepo } from './known-repos.js';
import { pendingFiles } from './pending-files.js';

/**
 * Saves what a person changed at `places` and no commit holds, before something is written over
 * them: what is in the history can be brought back.
 */
export async function savePending(repo: KnownRepo, places: readonly string[]): Promise<void> {
    const pending = await pendingFiles(repo.root, places);

    if (pending.size > 0) {
        await commitChange(repo, places, { kind: 'outside-edits', count: pending.size });
    }
}

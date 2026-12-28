import { run } from '../git/run.js';
import type { HistoryEntry } from './history-entry.js';
import { logHistory } from './log-history.js';

/** One change by its id, or null when it touched nothing of the work of the repo. */
export async function readHistoryEntry(root: string, id: string): Promise<HistoryEntry | null> {
    // An id the repo does not have is an answer, not a failure of git.
    const known = await run(['rev-parse', '--verify', `${id}^{commit}`], root).then(
        () => true,
        () => false,
    );

    if (!known) {
        return null;
    }

    const [entry] = await logHistory(root, ['--no-walk', id]);

    return entry ?? null;
}

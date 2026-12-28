import { run } from '../git/run.js';
import { hasCommits } from '../repo/has-commits.js';
import { hasUpstream } from '../repo/upstream.js';
import { HISTORY_PATHS } from './history-paths.js';

/**
 * The changes of the work that have not reached the origin yet, or null for a repo that syncs
 * with none. One that never sent anything has all of them left.
 */
export async function unsyncedChanges(root: string): Promise<ReadonlySet<string> | null> {
    if ((await run(['remote'], root)) === '' || !(await hasCommits(root))) {
        return null;
    }

    const range = (await hasUpstream(root)) ? '@{u}..HEAD' : 'HEAD';
    const listed = await run(
        ['rev-list', '--no-merges', '--full-history', range, '--', ...HISTORY_PATHS],
        root,
    );

    return new Set(listed === '' ? [] : listed.split('\n'));
}

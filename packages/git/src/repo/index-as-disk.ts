import { run } from '../git/run.js';
import { pathParts } from './path-parts.js';

/**
 * Puts each path in the index as it is on disk, a clashed one included, and out of it when the
 * file is gone. Not `add`: it refuses a path that is neither on disk nor in the index, which is
 * what a file is once the merge took it out and the caller takes it out again.
 */
export async function indexAsDisk(root: string, paths: readonly string[]): Promise<void> {
    for (const part of pathParts(paths)) {
        await run(['update-index', '--add', '--remove', '--', ...part], root);
    }
}

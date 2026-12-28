import { run } from '../git/run.js';
import { literally } from './literally.js';
import { pathParts } from './path-parts.js';

/**
 * Puts files in the index as they are on disk, and out of it when they are gone. A commit made by
 * `commitPaths` takes only what it names, so what waits here goes with nobody else's message.
 *
 * It takes the same lock a commit takes: the caller runs it in the turn of the other writes.
 */
export async function stageFiles(root: string, paths: readonly string[]): Promise<void> {
    for (const part of pathParts(paths.map(literally))) {
        await run(['add', '-A', '--', ...part], root);
    }
}

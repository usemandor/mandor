import { run } from '../git/run.js';
import { livePaths } from './commit-paths.js';
import { literally } from './literally.js';
import { pathParts } from './path-parts.js';
import { unstagedParts } from './unstaged-parts.js';

/**
 * The files under `paths` that git will not take, with every other one staged. One it refuses (a
 * repo of its own with no commit yet) makes the `add` of a whole part fail, so who commits many
 * files together asks which one it was.
 */
export async function refusedPaths(root: string, paths: readonly string[]): Promise<string[]> {
    const live = await livePaths(root, paths);

    for (const part of pathParts(live.map(literally))) {
        // It takes what it can and still answers with a failure: what is left says which.
        await run(['add', '-A', '--ignore-errors', '--', ...part], root).catch(() => undefined);
    }

    return (await unstagedParts(root, live)).flat();
}

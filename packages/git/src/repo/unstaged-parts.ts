import { run } from '../git/run.js';
import { literally } from './literally.js';
import { pathParts } from './path-parts.js';
import { pathsOf } from './paths-of.js';

/**
 * The files under `places` that are not in the index as they are on disk, the new and the deleted
 * ones included, in parts that `stageFiles` takes one at a time.
 */
export async function unstagedParts(root: string, places: readonly string[]): Promise<string[][]> {
    const files: string[] = [];

    for (const part of pathParts(places.map(literally))) {
        const args = ['ls-files', '-o', '-m', '-z', '--exclude-standard', '--', ...part];

        files.push(...pathsOf(await run(args, root)));
    }

    return pathParts(files);
}

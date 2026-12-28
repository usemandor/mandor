import { run } from '../git/run.js';
import { literally } from './literally.js';
import { pathParts } from './path-parts.js';
import { pathsOf } from './paths-of.js';

/**
 * The files git holds at `places` and under them, whether the disk still has them or not. Asked
 * a part of the list at a time: a process for each path would take seconds after a big delete.
 */
export async function trackedUnder(root: string, places: readonly string[]): Promise<string[]> {
    const files: string[] = [];

    for (const part of pathParts(places.map(literally))) {
        files.push(...pathsOf(await run(['ls-files', '-z', '--', ...part], root)));
    }

    return files;
}

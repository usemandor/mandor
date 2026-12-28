import { access } from 'node:fs/promises';
import { join } from 'node:path';

import { run } from '../git/run.js';
import { literally } from './literally.js';
import { pathParts } from './path-parts.js';
import { pathsOf } from './paths-of.js';

/**
 * The files on disk under `places`, saved or not yet; what the repo ignores, as the private
 * folder of this machine, is not among them.
 */
export async function trackedAndNew(root: string, places: readonly string[]): Promise<string[]> {
    const listed: string[] = [];

    for (const part of pathParts(places.map(literally))) {
        const args = ['ls-files', '-c', '-o', '-z', '--exclude-standard', '--', ...part];

        listed.push(...pathsOf(await run(args, root)));
    }

    const there = await Promise.all(
        listed.map((path) =>
            access(join(root, path)).then(
                () => true,
                () => false,
            ),
        ),
    );

    return listed.filter((_, at) => there[at] === true);
}

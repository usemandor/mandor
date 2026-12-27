import { run } from '../git/run.js';
import { pathsOf } from './paths-of.js';

/**
 * The paths any commit since `commit` touched, once each, relative to the root and with forward
 * slashes: one added and taken away again is named too, which the difference between both ends
 * would not say. With no commit to look from, every path git holds.
 */
export async function touchedSince(root: string, commit: string | null): Promise<string[]> {
    // No renames: a moved file is two changes, the path that is gone and the one that arrived.
    const listing =
        commit === null
            ? ['ls-files', '-z']
            : [
                  'log',
                  '--format=',
                  '--name-only',
                  '--no-renames',
                  '--diff-merges=first-parent',
                  '-z',
                  `${commit}..HEAD`,
              ];
    const printed = await run(listing, root);

    // Git may set a line break between what two commits list.
    return [...new Set(pathsOf(printed).map((path) => path.replace(/^\n+/u, '')))].filter(
        (path) => path !== '',
    );
}

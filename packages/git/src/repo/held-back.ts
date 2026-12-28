import { holdsNoSecretValue, inGroups } from '@mandor/store-fs';

import { run } from '../git/run.js';
import { literally } from './literally.js';
import { pathParts } from './path-parts.js';
import { pathsOf } from './paths-of.js';

/** The files the index holds under these paths that the last commit does not. */
export async function stagedUnder(root: string, parts: readonly string[][]): Promise<string[]> {
    const staged: string[] = [];

    for (const part of parts) {
        const args = ['diff', '--cached', '--name-only', '--no-renames', '-z', '--', ...part];

        staged.push(...pathsOf(await run(args, root)));
    }

    return staged;
}

/** The ones of `files`, from the root of the repo, that hold the value of a secret. */
export async function holdingSecrets(root: string, files: readonly string[]): Promise<string[]> {
    // A group at a time: a first commit can hold thousands.
    const fit = await inGroups(files, (file) => holdsNoSecretValue(root, file));

    return files.filter((_, index) => fit[index] !== true);
}

/**
 * Takes out of the index the files about to be committed that hold the value of a secret: no
 * commit of the app, the CLI or an agent carries one. The files on disk stay as they are.
 * Answers which they were.
 */
export async function holdBack(root: string, staged: readonly string[]): Promise<Set<string>> {
    const held = await holdingSecrets(root, staged);

    for (const part of pathParts(held.map(literally))) {
        await run(['reset', '-q', '--', ...part], root);
    }

    return new Set(held);
}

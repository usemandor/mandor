import { rm } from 'node:fs/promises';
import { basename, join } from 'node:path';

import { atomicWrite, nameInText, readAnyText, readTextOrNull } from '@mandor/store-fs';

import { holdingSecrets } from '../repo/held-back.js';
import { secretNamesIn } from './hide-secrets.js';
import { redacted } from './secret-safe.js';
import type { UndoPlan } from './undo-plan.js';

/** The files of a plan that come from the past alone: nothing of today is in their place. */
export async function returnedPaths(root: string, plan: UndoPlan): Promise<string[]> {
    const written = [...plan.writes.keys()];
    const today = await Promise.all(written.map((path) => readTextOrNull(join(root, path))));

    return [...plan.checkout, ...written.filter((_, at) => today[at] === null)];
}

/** What a person knows a file by: the name in it, or else the name of the file. */
function calledBy(path: string, text: string): string {
    const name = nameInText(path, text);

    return name === '' ? basename(path) : name;
}

/**
 * A copy of an environment made by hand can come back from the past with the value of a secret:
 * it returns without it, and one it cannot be taken out of does not return. Answers the names of
 * those that did not.
 */
export async function scrubReturned(root: string, paths: readonly string[]): Promise<string[]> {
    const left: string[] = [];

    for (const path of await holdingSecrets(root, paths)) {
        const text = await readAnyText(join(root, path));

        // One that left between the look and this read has nothing to scrub, and stays gone.
        if (text === null) {
            continue;
        }

        const safe = redacted(path, text, new Set(secretNamesIn(text)), true);

        if (safe === null) {
            await rm(join(root, path), { force: true });
            left.push(calledBy(path, text));
        } else {
            await atomicWrite(join(root, path), safe);
        }
    }

    return left;
}

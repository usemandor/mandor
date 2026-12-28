import { join } from 'node:path';

import { readTextOrNull, textHoldsSecret } from '@mandor/store-fs';

import type { ChangedFile } from '../history/history-entry.js';
import { subjectKindOf } from '../history/subject-kind.js';
import { sideText } from '../repo/blob-text.js';
import { secretNamesIn, withoutSecrets } from './hide-secrets.js';

/** The two sides of a file in a change, empty where the change had none. */
export type Sides = { before: string; after: string };

/** Whether a file is one the app keeps variables in, which is always written without secrets. */
export function holdsVariables(path: string): boolean {
    const kind = subjectKindOf(path);

    return kind === 'environment' || kind === 'globals';
}

/**
 * A text without the value of any of `names`, or null when it still holds the value of a secret:
 * a copy nobody can read, or one that keeps its variables where the app does not. The signs a
 * file of two bytes a letter leaves between them are taken out to look for the mark.
 */
export function redacted(
    path: string,
    text: string,
    names: ReadonlySet<string>,
    keepMarked: boolean,
): string | null {
    const hidden =
        names.size > 0 || holdsVariables(path) ? withoutSecrets(text, names, keepMarked) : text;

    return hidden === null || textHoldsSecret(path, hidden.replaceAll('\0', '')) ? null : hidden;
}

/**
 * The sides of a file fit to leave the history, whatever file it is: a variable that is secret
 * before, after or today carries no value in either. With `keepMarked` the side before also
 * stays marked, for it is the one that goes back to disk. Null when a side holds the value of a
 * secret that cannot be taken out of it.
 */
export async function secretSafeSides(
    root: string,
    file: ChangedFile,
    keepMarked: boolean,
): Promise<Sides | null> {
    const before = await sideText(root, file.before);
    const after = await sideText(root, file.after);
    // A folder can stand today where the file was.
    const today = (await readTextOrNull(join(root, file.path)).catch(() => null)) ?? '';
    const names = new Set([before, after, today].flatMap(secretNamesIn));
    const safeBefore = redacted(file.path, before, names, keepMarked);
    const safeAfter = redacted(file.path, after, names, false);

    return safeBefore === null || safeAfter === null
        ? null
        : { before: safeBefore, after: safeAfter };
}

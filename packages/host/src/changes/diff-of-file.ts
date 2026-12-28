import { childNames, fileTexts, unitFiles } from '@mandor/git';
import type { ChangeDiff, ChangeDiffRequest, ChangeDiffView } from '@mandor/ipc';
import { diffParts, readParts, textLines, type DiffPart, type FilePart } from '@mandor/merge';
import { MIB_BYTES } from '@mandor/schema';

import { limitsInForce } from '../limits/limits-in-force.js';
import { ORDER, shownDiff } from '../repo/shown-parts.js';

type Reader = (path: string, text: string | null) => FilePart[];

/** The file as it is written: one part with no name of its own. */
function asWritten(_path: string, text: string | null): FilePart[] {
    return text === null ? [] : [{ name: '', lines: textLines(text) }];
}

/** The two files of a thing that moved, or the one of a thing that stayed, and its change. */
type Compared = { root: string; change: string; from: string; path: string };

/**
 * The parts as a person reads them. What an order lists is named as each side of the change held
 * it, read only when an order is shown.
 */
async function readable(
    { root, change, from, path }: Compared,
    parts: DiffPart[],
): Promise<DiffPart[]> {
    const ordered = parts.some((part) => part.name === ORDER);
    const [before, after] = ordered
        ? await Promise.all([childNames(root, `${change}^`, from), childNames(root, change, path)])
        : [new Map<string, string>(), new Map<string, string>()];

    return shownDiff(parts, { before, after: new Map([...before, ...after]) });
}

type View = {
    read: Reader;
    shown: (compared: Compared, parts: DiffPart[]) => Promise<DiffPart[]>;
};

/** How each view reads a file and what it shows of it: the text stands as it is written. */
const VIEWS: Record<ChangeDiffView, View> = {
    parts: { read: readParts, shown: readable },
    text: { read: asWritten, shown: (_compared, parts) => Promise.resolve(parts) },
};

/** Whether a side weighs more than what is compared, which would hold main and the window. */
function over(texts: (string | null)[], mib: number): boolean {
    return texts.some((text) => Buffer.byteLength(text ?? '') > mib * MIB_BYTES);
}

/**
 * One thing of a change compared line by line, or null when the change has no such file. The
 * texts it reads carry no value of a secret variable; when they cannot be shown at all, the
 * answer says so instead of comparing nothing with nothing, and so for a file over the limit.
 */
export async function diffOfFile(
    root: string,
    { change, file, view }: ChangeDiffRequest,
): Promise<ChangeDiff | null> {
    const files = await unitFiles(root, change, file);
    const path = files.at(-1)?.path;
    const texts = await fileTexts(root, change, file);

    if (path === undefined || texts === null) {
        return null;
    }

    if (texts.before === null && texts.after === null) {
        return { parts: null };
    }

    const { compareMb } = limitsInForce();

    if (over([texts.before, texts.after], compareMb)) {
        return { parts: null, overMb: compareMb };
    }

    const { read, shown } = VIEWS[view];
    const parts = diffParts(read(path, texts.before), read(path, texts.after));
    const from = files[0]?.path ?? path;

    return { parts: await shown({ root, change, from, path }, parts) };
}

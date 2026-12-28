import { type FileInput, openClash, type OpenedClash } from '@mandor/merge';

/** The last file opened and what it was opened from. One: a page shows one file at a time. */
let last: { sides: FileInput; opened: OpenedClash | undefined } | undefined;

function sameSides(one: FileInput, other: FileInput): boolean {
    const same = one.path === other.path && one.base === other.base;

    return same && one.ours === other.ours && one.theirs === other.theirs;
}

/** The file opened. A side picked over the same three texts reads none of them again. */
export function openedClash(sides: FileInput): OpenedClash | undefined {
    if (last === undefined || !sameSides(last.sides, sides)) {
        last = { sides, opened: openClash(sides) };
    }

    return last.opened;
}

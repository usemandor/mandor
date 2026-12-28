import type { NoticeCode } from '@mandor/ipc';

import type { NoticeOutbox } from './raise-notice.js';

/** The two codes of one thing said about files: with their names, and when none carries one. */
export type FileNoticeCodes = { named: NoticeCode; unnamed: NoticeCode };

/** More names than this and the rest are only counted: a toast is not a directory listing. */
const NAMES_SHOWN = 5;

/** The files each outbox already told, by notice, with the name each one carries (`''` if none). */
const told = new WeakMap<NoticeOutbox, Map<string, Map<string, string>>>();

/** The files of one notice that this outbox has already been told about. */
export function toldFiles(outbox: NoticeOutbox, key: string): Map<string, string> {
    const byKey = told.get(outbox) ?? new Map<string, Map<string, string>>();
    const known = byKey.get(key) ?? new Map<string, string>();

    byKey.set(key, known);
    told.set(outbox, byKey);

    return known;
}

/** Opening an origin again is asking to be told again: what was told about it is forgotten. */
export function forgetToldFiles(outbox: NoticeOutbox): void {
    told.delete(outbox);
}

/**
 * What the toast lists: the names the files carry, each once. A file that carries none has no name
 * to list, so when any is left out, or there are too many, the list ends in `…`.
 */
function shown(known: ReadonlyMap<string, string>): string[] {
    const all = [...known.values()];
    const names = [...new Set(all.filter((name) => name !== ''))].sort();
    const hidden = names.length > NAMES_SHOWN || (names.length > 0 && all.includes(''));

    return hidden ? [...names.slice(0, NAMES_SHOWN), '…'] : names;
}

/**
 * Says something about the files told so far: the window gets a code with the count and the names
 * the files carry, never a path or an id, under one key so it folds into a single toast.
 */
export function raiseFiles(
    outbox: NoticeOutbox,
    codes: FileNoticeCodes,
    key: string,
    known: ReadonlyMap<string, string>,
): void {
    const names = shown(known);
    const code = names.length > 0 ? codes.named : codes.unnamed;

    outbox.raise(code, 'warning', { count: known.size, names }, key);
}

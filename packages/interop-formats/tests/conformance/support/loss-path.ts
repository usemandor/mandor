import type { DegradationCode, OutlineLoss } from '@mandor/interop-core';

import type { Change } from './keyed-differences.js';

/**
 * What says a difference: the note the person reads before the document leaves, the degradation the
 * import answers with, or what the format writes on its own, which takes nothing from anybody.
 */
export type Answer =
    { note: OutlineLoss } | { degradation: DegradationCode } | { filledIn: string };

/** What a row asks of a difference besides its place: which entry went, or what came. */
export type ChangeTest = (change: Change) => boolean;

/**
 * One family of fields a format does not keep, and what says so. A row whose place holds more
 * than one kind of thing, like a connection of any transport, names the one it is about in `when`.
 */
export type LossRow = Answer & { path: RegExp; when?: ChangeTest };

const ANY_ENTRY = String.raw`\[[^\]]*\]`;
const ADDED_ENTRY = String.raw`\[\+[^\]]*\]`;
const ANY_FOLDERS = String.raw`(?:folders\[[^\]]*\]\.)*`;

const TOKENS = new Map([
    ['[]', ANY_ENTRY],
    ['[+]', ADDED_ENTRY],
    ['…', ANY_FOLDERS],
]);

function escaped(text: string): string {
    return text.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`);
}

/**
 * The expression of a family of paths, anchored at both ends. `[]` stands for any entry of a
 * list, by index or by name, `[+]` for an entry the other side added, and `…` for the folders
 * between a collection and what it holds, at any depth: `at('collections[].…items[].auth.prefix')`.
 */
export function at(template: string): RegExp {
    const source = template
        .split(/(\[\+\]|\[\]|…)/u)
        .map((part) => TOKENS.get(part) ?? escaped(part))
        .join('');

    return new RegExp(`^${source}$`, 'u');
}

/** A row of a ledger: the family of places, what says the loss there, and what it asks of the difference. */
export function row(template: string, answer: Answer, when?: ChangeTest): LossRow {
    return { path: at(template), ...answer, ...(when === undefined ? {} : { when }) };
}

/** Whether a row declares a difference: the place matches, and the difference is the one it is about. */
export function declares(lossRow: LossRow, change: Change): boolean {
    return lossRow.path.test(change.path) && (lossRow.when?.(change) ?? true);
}

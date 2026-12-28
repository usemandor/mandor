import type { AnyNode } from 'acorn';

import type { ScriptRange } from '../dialect.js';

import type { CryptoScript } from './crypto-script.js';
import { replace, type Draft, type WrittenUse } from './draft.js';
import type { SecretRead } from './secret-reads.js';

/** One use being written: the script, its edits so far and the use they are of. */
export type Writing = { script: CryptoScript; draft: Draft; found: WrittenUse };

export function rangeOf({ start, end }: AnyNode): ScriptRange {
    return { from: start, to: end };
}

/** Whether nothing that would be written over holds a comment. */
export function isClear({ script }: Writing, ...ranges: readonly ScriptRange[]): boolean {
    return ranges.every(({ from, to }) => !/\/[/*]/u.test(script.source.slice(from, to)));
}

export function writeSecrets({ draft, found }: Writing, secrets: readonly SecretRead[]): void {
    for (const { name, node } of secrets) {
        replace(draft, found, { ...rangeOf(node), text: `'{{${name}}}'` });
    }
}

/** What goes before and after `inner`, which stays, once `outer` is written anew around it. */
export function around(outer: AnyNode, inner: AnyNode): [ScriptRange, ScriptRange] {
    return [
        { from: outer.start, to: inner.start },
        { from: inner.end, to: outer.end },
    ];
}

/** `carried` is what of the source the two texts write again, as the key of an HMAC. */
export function wrap(
    { draft, found }: Writing,
    [before, after]: readonly [ScriptRange, ScriptRange],
    [prefix, suffix]: readonly [string, string],
    carried?: ScriptRange,
): void {
    replace(draft, found, { ...before, carried, text: prefix });
    replace(draft, found, { ...after, carried, text: suffix });
}

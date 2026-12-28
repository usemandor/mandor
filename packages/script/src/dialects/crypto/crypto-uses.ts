import type { AnyNode, Program } from 'acorn';

import { callOf, wordOf } from '../chain-words.js';
import type { Found } from '../held-groups.js';

import { apiRootsIn, type ApiRoot, type Requirement } from './api-roots.js';
import { cryptoScript, type CryptoScript } from './crypto-script.js';
import { parsedBytes, parsedText, spelledAs, stringified } from './cryptojs-encoding.js';
import { hashed, signed, type Convert } from './cryptojs-signing.js';
import type { Draft, WrittenUse } from './draft.js';
import { ENCODINGS, HASH_CALLS, HMAC_CALLS } from './library-calls.js';
import { writeNodeSigning } from './node-signing.js';
import type { Writing } from './writing.js';

/** How each name of CryptoJS is written in `mandor.`: one with no entry has no match. */
const CONVERSIONS: ReadonlyMap<string, Convert> = new Map([
    ...[...HASH_CALLS].map(([path, algorithm]): [string, Convert] => [path, hashed(algorithm)]),
    ...[...HMAC_CALLS].map(([path, algorithm]): [string, Convert] => [path, signed(algorithm)]),
    ...[...ENCODINGS].flatMap(([encoder, encoding]): [string, Convert][] => [
        [`enc.${encoder}`, spelledAs(encoding)],
        [`enc.${encoder}.stringify`, stringified(encoding)],
    ]),
    ['enc.Utf8.parse', parsedText],
    ['enc.Base64.parse', parsedBytes('Base64')],
    ['enc.Hex.parse', parsedBytes('Hex')],
]);

/**
 * One use: the nodes down to where its name ends, what that name reads off its library and how
 * big what it writes is.
 */
type Use = {
    root: ApiRoot;
    end: AnyNode;
    ancestors: readonly AnyNode[];
    path: string;
    size: number;
};

/** Whether the chain that holds `inner` goes on at `holder`: a member of it, or its call. */
function goesOn(holder: AnyNode, inner: AnyNode): boolean {
    return (
        (holder.type === 'MemberExpression' && holder.object === inner) ||
        (holder.type === 'CallExpression' && holder.callee === inner)
    );
}

/** What a use writes: the chain that starts at its name or, of a name alone, what takes it. */
function writtenBy(end: AnyNode, above: readonly AnyNode[]): AnyNode {
    let written = end;

    for (const holder of above) {
        const chained = goesOn(holder, written);

        if (chained || written === end) {
            written = holder;
        }

        if (!chained) {
            break;
        }
    }

    return written;
}

/** The members read off the name at `node`, outwards, and the node where they end. */
function namedFrom(node: AnyNode, above: readonly AnyNode[]): { end: AnyNode; words: string[] } {
    let end = node;
    const words: string[] = [];

    for (const holder of above) {
        if (holder.type !== 'MemberExpression' || holder.object !== end || holder.computed) {
            break;
        }

        words.push(wordOf(holder));
        end = holder;
    }

    return { end, words };
}

function useOf(root: ApiRoot): Use {
    const above = root.ancestors.slice(0, -1).toReversed();
    const { end, words } = namedFrom(root.node, above);
    const written = writtenBy(end, above.slice(words.length));

    return {
        ancestors: root.ancestors.slice(0, root.ancestors.length - words.length),
        end,
        path: words.join('.'),
        root,
        size: written.end - written.start,
    };
}

type Run = { script: CryptoScript; draft: Draft };

function converted(run: Run, found: WrittenUse, { ancestors, end, path, root }: Use): boolean {
    const writing: Writing = { ...run, found };

    if (root.api === 'node') {
        return writeNodeSigning(writing, root.ancestors);
    }

    const convert = CONVERSIONS.get(path);
    const call = callOf(end, ancestors.at(-2));

    return convert?.(writing, { ancestors, call }) ?? false;
}

function written(run: Run, use: Use, group: number): void {
    const found: WrittenUse = {
        dialect: use.root.api,
        edits: [],
        from: use.root.node.start,
        group,
        source: false,
        to: use.end.end,
        translatable: true,
    };

    const at = run.draft.founds.push(found) - 1;

    if (!converted(run, found, use)) {
        run.draft.founds[at] = { ...found, edits: undefined, translatable: false };
    }
}

/** A `require` goes once nothing that came from it is left as it was. */
function requirementFound(
    { founds }: Draft,
    { api, cut, statement }: Requirement,
    group: number,
): Found {
    const done = founds.every((use) => use.dialect !== api || use.translatable);

    return {
        dialect: api,
        edits: done ? [{ ...cut, text: '' }] : undefined,
        from: statement.from,
        group,
        source: false,
        to: statement.to,
        translatable: done,
    };
}

/**
 * The uses of another app, `founds`, with those of CryptoJS and of the `crypto` of Node after
 * them, written in `mandor.crypto` where the signature stays the same.
 */
export function withCryptoUses(
    program: Program,
    source: string,
    secrets: ReadonlySet<string>,
    founds: Found[],
): Found[] {
    const { requirements, roots } = apiRootsIn(program, source);

    if (roots.length === 0 && requirements.length === 0) {
        return founds;
    }

    const run: Run = {
        draft: { founds: [...founds], source },
        script: cryptoScript(program, source, secrets, roots),
    };
    // What is inside another goes first: the outer one takes its text as written by then.
    const uses = roots.map(useOf).toSorted((one, other) => one.size - other.size);

    uses.forEach((use, index) => {
        written(run, use, -(index + 1));
    });

    requirements.forEach((requirement, index) => {
        const group = -(uses.length + index + 1);

        run.draft.founds.push(requirementFound(run.draft, requirement, group));
    });

    return run.draft.founds;
}

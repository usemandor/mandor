import type { AnyNode, Identifier } from 'acorn';

import { bindingOf } from '../bindings.js';
import { wordOf } from '../chain-words.js';
import { byType, on, type NodeTable } from '../node-table.js';

import { libraryPath, type CryptoScript } from './crypto-script.js';
import { HASH_CALLS, HMAC_CALLS, type Kind } from './library-calls.js';

type Ancestors = readonly AnyNode[];

const TARGETS: NodeTable<[], AnyNode> = new Map([
    on('VariableDeclarator', ({ id }) => id),
    on('AssignmentExpression', ({ left }) => left),
]);

/** The name the last of `ancestors` is written into, or none. */
function boundTo(ancestors: Ancestors): Identifier | undefined {
    const target = byType(TARGETS, ancestors.at(-2));

    if (target?.type !== 'Identifier') {
        return undefined;
    }

    return target;
}

/** Whether every place the value goes, straight or through a name, passes `takes`. */
function everyUse(
    script: CryptoScript,
    ancestors: Ancestors,
    takes: (use: Ancestors) => boolean,
): boolean {
    const name = boundTo(ancestors);

    if (name === undefined) {
        return takes(ancestors);
    }

    const binding = bindingOf(name.name, ancestors);

    return (script.names.reads.get(binding) ?? []).every(takes);
}

/** A digest is its own text: read as one, anything but `toString` of a WordArray has no match. */
function readAsText(ancestors: Ancestors): boolean {
    const holder = ancestors.at(-2);
    const read = holder?.type === 'MemberExpression' && holder.object === ancestors.at(-1);

    return !read || wordOf(holder) === 'toString';
}

export function isKeptAsText(script: CryptoScript, ancestors: Ancestors): boolean {
    return everyUse(script, ancestors, readAsText);
}

function isArgument(node: AnyNode | undefined, call: AnyNode | undefined): boolean {
    return call?.type === 'CallExpression' && call.arguments.some((given) => given === node);
}

/** The call an argument goes to, by its path in CryptoJS. */
function takenBy(script: CryptoScript, ancestors: Ancestors): string | undefined {
    const call = ancestors.at(-2);

    if (call?.type !== 'CallExpression' || !isArgument(ancestors.at(-1), call)) {
        return undefined;
    }

    return libraryPath(script, call.callee);
}

/** `value.toString(CryptoJS.enc.Base64)`. */
function isSpelledBase64(script: CryptoScript, ancestors: Ancestors): boolean {
    const member = ancestors.at(-2);
    const call = ancestors.at(-3);

    if (member?.type !== 'MemberExpression' || call?.type !== 'CallExpression') {
        return false;
    }

    const [encoder] = call.arguments;

    return (
        wordOf(member) === 'toString' &&
        encoder !== undefined &&
        libraryPath(script, encoder) === 'enc.Base64'
    );
}

/** Whether what a parser of CryptoJS gives stays right once written as text or bytes. */
function takesParsed(script: CryptoScript, ancestors: Ancestors, kind: Kind): boolean {
    const path = takenBy(script, ancestors) ?? '';

    if (HASH_CALLS.has(path) || HMAC_CALLS.has(path)) {
        return true;
    }

    return (
        kind === 'utf8' && (path === 'enc.Base64.stringify' || isSpelledBase64(script, ancestors))
    );
}

export function isOnlySigned(script: CryptoScript, ancestors: Ancestors, kind: Kind): boolean {
    return everyUse(script, ancestors, (use) => takesParsed(script, use, kind));
}

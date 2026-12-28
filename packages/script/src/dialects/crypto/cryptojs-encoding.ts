import type { AnyNode, CallExpression, MemberExpression } from 'acorn';

import { wordOf } from '../chain-words.js';

import { isOnlySigned } from './consumers.js';
import { plainArguments } from './crypto-script.js';
import type { Convert } from './cryptojs-signing.js';
import { replace } from './draft.js';
import { kindOf } from './library-calls.js';
import { holdsSecret, secretsIn } from './secret-reads.js';
import { around, isClear, wrap, writeSecrets, type Writing } from './writing.js';

const BASE64_OF_TEXT: [string, string] = [
    'btoa(String.fromCharCode(...new TextEncoder().encode(',
    ')))',
];

/** What goes around the text each of these encoders parses, to give the same bytes. */
const BYTES = {
    Base64: ['Uint8Array.from(atob(', '), (c) => c.charCodeAt(0))'],
    Hex: ['Uint8Array.from((', ').match(/../g) ?? [], (h) => parseInt(h, 16))'],
} as const;

function argumentOf(call: CallExpression | undefined): AnyNode | undefined {
    return call === undefined ? undefined : plainArguments(call, 1)?.[0];
}

/** `CryptoJS.enc.Utf8.parse(text)`, which is the text itself where `mandor` signs. */
export const parsedText: Convert = (writing, { ancestors, call }) => {
    const text = argumentOf(call);

    if (call === undefined || text === undefined) {
        return false;
    }

    const secrets = secretsIn(writing.script, text);
    const cut = around(call, text);

    if (secrets === undefined || !isClear(writing, ...cut)) {
        return false;
    }

    // A secret may only be signed: the base64 of its name would say nothing of it.
    const kind = secrets.length > 0 ? 'bytes' : 'utf8';

    if (!isOnlySigned(writing.script, ancestors.slice(0, -1), kind)) {
        return false;
    }

    writeSecrets(writing, secrets);
    wrap(writing, cut, ['', '']);

    return true;
};

/** `CryptoJS.enc.Base64.parse(text)` and its Hex twin: the bytes the text spells. */
export function parsedBytes(encoder: keyof typeof BYTES): Convert {
    return (writing, { ancestors, call }) => {
        const text = argumentOf(call);

        if (call === undefined || text === undefined) {
            return false;
        }

        const cut = around(call, text);

        if (holdsSecret(writing.script, text) || !isClear(writing, ...cut)) {
            return false;
        }

        if (!isOnlySigned(writing.script, ancestors.slice(0, -1), 'bytes')) {
            return false;
        }

        wrap(writing, cut, BYTES[encoder]);

        return true;
    };
}

/** Whether `value` may be written as the base64 of its text. */
function isText(writing: Writing, value: AnyNode, encoding: string): boolean {
    return (
        encoding === 'base64' &&
        kindOf(writing.script, value) === 'utf8' &&
        !holdsSecret(writing.script, value)
    );
}

/** `CryptoJS.enc.Base64.stringify(value)`. */
export function stringified(encoding: string): Convert {
    return (writing, { call }) => {
        const value = argumentOf(call);

        if (call === undefined || value === undefined) {
            return false;
        }

        const cut = around(call, value);

        if (!isClear(writing, ...cut)) {
            return false;
        }

        if (kindOf(writing.script, value) === 'digest') {
            wrap(writing, cut, ['', `.${encoding}`]);

            return true;
        }

        if (!isText(writing, value, encoding)) {
            return false;
        }

        wrap(writing, cut, BASE64_OF_TEXT);

        return true;
    };
}

type Spelling = { call: CallExpression; member: MemberExpression };

/**
 * The `value.toString(…)` whose only argument ends `ancestors`, or none. Asked of a name that is
 * not called, so in a call of one argument it is that argument.
 */
function spellingOf(ancestors: readonly AnyNode[]): Spelling | undefined {
    const call = ancestors.at(-2);

    if (call?.type !== 'CallExpression' || call.arguments.length !== 1) {
        return undefined;
    }

    const { callee } = call;

    if (callee.type !== 'MemberExpression' || wordOf(callee) !== 'toString') {
        return undefined;
    }

    return { call, member: callee };
}

/** `value.toString(CryptoJS.enc.Base64)`: the encoder says which spelling of the value. */
export function spelledAs(encoding: string): Convert {
    return (writing, { ancestors, call: invoked }) => {
        const spelling = invoked === undefined ? spellingOf(ancestors) : undefined;

        if (spelling === undefined) {
            return false;
        }

        const { call, member } = spelling;
        const value = member.object;
        const dot = writing.script.source.lastIndexOf('.', member.property.start);
        const tail = { from: dot, to: call.end };

        if (kindOf(writing.script, value) === 'digest' && isClear(writing, tail)) {
            replace(writing.draft, writing.found, { ...tail, text: `.${encoding}` });

            return true;
        }

        const cut = around(call, value);

        if (!isText(writing, value, encoding) || !isClear(writing, ...cut)) {
            return false;
        }

        wrap(writing, cut, BASE64_OF_TEXT);

        return true;
    };
}

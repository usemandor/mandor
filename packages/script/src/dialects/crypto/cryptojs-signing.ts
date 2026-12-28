import type { AnyNode, CallExpression } from 'acorn';

import { isKeptAsText } from './consumers.js';
import { plainArguments } from './crypto-script.js';
import { textOf } from './draft.js';
import { secretsIn } from './secret-reads.js';
import { around, isClear, rangeOf, wrap, writeSecrets, type Writing } from './writing.js';

/** A name of CryptoJS as the script uses it: the nodes down to it, and its call if it has one. */
type Site = { ancestors: readonly AnyNode[]; call: CallExpression | undefined };

/** Writes a use anew, or says it cannot and leaves it as it was. */
export type Convert = (writing: Writing, site: Site) => boolean;

/** `CryptoJS.SHA256(data)`. */
export function hashed(algorithm: string): Convert {
    return (writing, { ancestors, call }) => {
        const [data] = call === undefined ? [] : (plainArguments(call, 1) ?? []);

        if (call === undefined || data === undefined) {
            return false;
        }

        const secrets = secretsIn(writing.script, data);
        const cut = around(call, data);

        if (secrets === undefined || !isClear(writing, ...cut)) {
            return false;
        }

        if (!isKeptAsText(writing.script, ancestors.slice(0, -1))) {
            return false;
        }

        writeSecrets(writing, secrets);
        wrap(writing, cut, [`mandor.crypto.hash('${algorithm}', `, ')']);

        return true;
    };
}

/** `CryptoJS.HmacSHA256(data, key)`, which `mandor` takes key first. */
export function signed(algorithm: string): Convert {
    return (writing, { ancestors, call }) => {
        const [data, key] = call === undefined ? [] : (plainArguments(call, 2) ?? []);

        if (call === undefined || data === undefined || key === undefined) {
            return false;
        }

        const inData = secretsIn(writing.script, data);
        const inKey = secretsIn(writing.script, key);
        const moved = [
            { from: call.start, to: data.start },
            { from: data.end, to: key.start },
            { from: key.end, to: call.end },
        ];

        if (inData === undefined || inKey === undefined || !isClear(writing, ...moved)) {
            return false;
        }

        if (!isKeptAsText(writing.script, ancestors.slice(0, -1))) {
            return false;
        }

        writeSecrets(writing, [...inData, ...inKey]);

        const keyText = textOf(writing.draft, rangeOf(key));
        const opening = `mandor.crypto.hmac('${algorithm}', ${keyText}, `;

        wrap(writing, around(call, data), [opening, ')'], rangeOf(key));

        return true;
    };
}

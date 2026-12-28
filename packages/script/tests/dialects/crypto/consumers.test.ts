import { describe, expect, it } from 'vitest';

import { isKeptAsText, isOnlySigned } from '../../../src/dialects/crypto/consumers.js';
import type { CryptoScript } from '../../../src/dialects/crypto/crypto-script.js';
import { scriptOf } from './support.js';
import { ancestor } from 'acorn-walk';
import type { AnyNode } from 'acorn';

/** A script, and the nodes down to its first call written as `text`. */
function callIn(source: string, text: string): [CryptoScript, AnyNode[]] {
    const { program, script } = scriptOf(source);
    let found: AnyNode[] = [];

    ancestor(program, {
        CallExpression: (node, _state, ancestors: AnyNode[]) => {
            if (source.slice(node.start, node.end) === text && found.length === 0) {
                found = [...ancestors];
            }
        },
    });

    return [script, found];
}

function keptAsText(after: string): boolean {
    return isKeptAsText(...callIn(`const d = hash(); ${after}`, 'hash()'));
}

function onlySigned(source: string, kind: 'utf8' | 'bytes'): boolean {
    return isOnlySigned(...callIn(source, 'parse()'), kind);
}

describe('where a value of CryptoJS goes', () => {
    it('keeps a digest that is only read as text', () => {
        expect(keptAsText('send(d, d.toString(), "a" + d);')).toBe(true);
        expect(keptAsText('send(d.words);')).toBe(false);
        expect(isKeptAsText(...callIn('send(hash().sigBytes);', 'hash()'))).toBe(false);
    });

    it('takes what was parsed only where it is signed, and UTF-8 where it is encoded', () => {
        expect(onlySigned('CryptoJS.SHA1(parse());', 'bytes')).toBe(true);
        expect(onlySigned('x = parse(); CryptoJS.HmacSHA1(x, x);', 'bytes')).toBe(true);
        expect(onlySigned('CryptoJS.enc.Base64.stringify(parse());', 'utf8')).toBe(true);
        expect(onlySigned('parse().toString(CryptoJS.enc.Base64);', 'utf8')).toBe(true);
        expect(onlySigned('CryptoJS.enc.Base64.stringify(parse());', 'bytes')).toBe(false);
        expect(onlySigned('const x = parse(); send(x);', 'utf8')).toBe(false);
    });
});

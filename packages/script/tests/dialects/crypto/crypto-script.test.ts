import type { CallExpression, Identifier } from 'acorn';
import { describe, expect, it } from 'vitest';

import {
    calledPath,
    libraryPath,
    plainArguments,
    soleValue,
    writtenTo,
} from '../../../src/dialects/crypto/crypto-script.js';
import { nodeIn } from './support.js';

describe('the script crypto is read in', () => {
    it('reads the path a node goes off CryptoJS, and none off anything else', () => {
        const { node, script } = nodeIn('CryptoJS.enc.Utf8.parse("a")', 'CryptoJS.enc.Utf8');
        const other = nodeIn('other.enc', 'other.enc');

        expect(libraryPath(script, node)).toBe('enc.Utf8');
        expect(libraryPath(other.script, other.node)).toBeUndefined();
        expect(calledPath(script, node)).toBeUndefined();
    });

    it('gives the value of a name written once, and none of one written twice', () => {
        const once = nodeIn('const a = 1; use(a);', 'a');
        const twice = nodeIn('let a = 1; a += 2; use(a);', 'a');

        expect(soleValue(once.script, once.node as Identifier)).toMatchObject({ value: 1 });
        expect(soleValue(twice.script, twice.node as Identifier)).toBeUndefined();
        expect(writtenTo(twice.script, 'nobody')).toEqual([]);
    });

    it('takes the arguments of a call only as many as asked, none spread', () => {
        const two = nodeIn('f(a, b)', 'f(a, b)').node as CallExpression;
        const spread = nodeIn('f(...a)', 'f(...a)').node as CallExpression;

        expect(plainArguments(two, 2)).toHaveLength(2);
        expect(plainArguments(two, 1)).toBeUndefined();
        expect(plainArguments(spread, 1)).toBeUndefined();
    });
});

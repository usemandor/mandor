import { describe, expect, it } from 'vitest';

import { firstNameThat, namedApart } from '../../src/import/named-apart.js';

describe('namedApart', () => {
    it('keeps the names that already differ', () => {
        const named = namedApart([{ name: 'A' }, { name: 'B' }], 'Format');

        expect(named.map((document) => document.name)).toEqual(['A', 'B']);
    });

    it('numbers the later of two documents with one name', () => {
        const named = namedApart([{ name: 'A' }, { name: 'A' }, { name: 'A' }], 'Format');

        expect(named.map((document) => document.name)).toEqual(['A', 'A (2)', 'A (3)']);
    });

    it('gives a document with no name the word of its format', () => {
        const named = namedApart([{ name: ' ', size: 1 }], 'Format');

        expect(named).toEqual([{ name: 'Format', size: 1 }]);
    });
});

describe('firstNameThat', () => {
    it('is the name itself when it suits, and the first number that does when it does not', () => {
        const taken = ['ping', 'ping (2)'];

        expect(firstNameThat('pong', (each) => !taken.includes(each))).toBe('pong');
        expect(firstNameThat('ping', (each) => !taken.includes(each))).toBe('ping (3)');
    });

    it('is never the one name an object does not hold as a key', () => {
        expect(firstNameThat('__proto__')).toBe('__proto__ (2)');
        expect(firstNameThat('constructor')).toBe('constructor');
    });
});

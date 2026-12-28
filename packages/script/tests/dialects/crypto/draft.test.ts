import { describe, expect, it } from 'vitest';

import {
    replace,
    textOf,
    type Draft,
    type WrittenUse,
} from '../../../src/dialects/crypto/draft.js';
import { foreignUsesOf, translateScript } from '../../../src/dialects/translate-script.js';

function use(group: number, edits: WrittenUse['edits']): WrittenUse {
    return {
        dialect: 'cryptojs',
        edits,
        from: 0,
        group,
        source: false,
        to: 1,
        translatable: true,
    };
}

describe('the draft of a conversion', () => {
    it('gives a stretch with the edits inside it, and leaves the others out', () => {
        const draft: Draft = {
            founds: [
                use(1, [
                    { from: 0, text: 'A', to: 1 },
                    { from: 4, text: 'E', to: 5 },
                ]),
            ],
            source: 'abcdefg',
        };

        expect(textOf(draft, { from: 3, to: 6 })).toBe('dEf');
    });

    it('takes what an edit writes over off its use, which goes with the one that wrote', () => {
        const inner = use(1, [{ from: 2, text: 'X', to: 3 }]);
        const alike = use(1, []);
        const outer = use(2, []);
        const draft: Draft = { founds: [inner, alike, outer], source: 'abcdefg' };

        replace(draft, outer, { from: 1, text: 'Y', to: 4 });

        expect(inner).toMatchObject({ edits: [], group: 2 });
        expect(alike.group).toBe(2);
        expect(outer.edits).toEqual([{ from: 1, text: 'Y', to: 4 }]);
    });
});

const SECRETS: ReadonlySet<string> = new Set(['k']);

/** A use with no match is pending only while its text stands. */
describe('a name a conversion writes over', () => {
    it.each([
        'CryptoJS.SHA256(pm["environment"].get("k"));',
        'CryptoJS.SHA256(pm.environment["get"]("k"));',
        'CryptoJS.SHA256(insomnia["baseEnvironment"].get("k"));',
        'CryptoJS.SHA256(bru["getEnvVar"]("k"));',
        'CryptoJS.HmacSHA256(a, CryptoJS.enc.Utf8.parse(pm["environment"].get("k")));',
        'crypto.createHmac("sha1", pm["environment"].get("k")).update(a).digest("hex");',
    ])('is no longer pending once its text is gone: %s', (source) => {
        const { text, untranslated } = translateScript(source, undefined, SECRETS);

        expect(text).toContain("'{{k}}'");
        expect(untranslated).toEqual([]);
        expect(foreignUsesOf(source, SECRETS).every((use) => use.translatable)).toBe(true);
    });

    it.each([
        'CryptoJS.HmacSHA256(a, pm.cookies.get("x"));',
        'crypto.createHmac("md5", pm.cookies.get("x")).update(a).digest("hex");',
    ])('stays pending when its text moves with the key: %s', (source) => {
        const { text, untranslated } = translateScript(source, undefined, SECRETS);

        expect(text).toContain('mandor.crypto.hmac(');
        expect(text).toContain('pm.cookies.get("x")');
        expect(untranslated.map(({ dialect }) => dialect)).toEqual(['postman']);
    });
});

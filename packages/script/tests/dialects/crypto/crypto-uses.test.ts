import { describe, expect, it } from 'vitest';

import { withCryptoUses } from '../../../src/dialects/crypto/crypto-uses.js';
import { foreignUsesOf, translateScript } from '../../../src/dialects/translate-script.js';
import { programOf } from './support.js';

describe('the crypto of a script', () => {
    it('adds nothing to a script that signs nothing', () => {
        const founds = withCryptoUses(programOf('a();'), 'a();', new Set(), []);

        expect(founds).toEqual([]);
    });

    it('marks each use, convertible or not', () => {
        const source = 'CryptoJS.MD5(a); CryptoJS.AES.encrypt(a, b); crypto.randomBytes(1);';

        expect(
            foreignUsesOf(source)
                .map(({ dialect, from, translatable }) => [dialect, from, translatable])
                .sort(),
        ).toEqual([
            ['cryptojs', 0, true],
            ['cryptojs', 17, false],
            ['node', 45, false],
        ]);
    });

    it('takes a require out only once everything it gave is written', () => {
        const all = 'var C = require("crypto-js");\nC.MD5(a);';
        const some = 'var C = require("crypto-js");\nC.MD5(a); C.AES.encrypt(a, b);';

        expect(translateScript(all).text).toBe("mandor.crypto.hash('md5', a);");
        expect(translateScript(some).text).toBe(
            'var C = require("crypto-js");\nmandor.crypto.hash(\'md5\', a); C.AES.encrypt(a, b);',
        );
    });

    it('converts together what a signature takes off the script, at any of its uses', () => {
        const source = 'CryptoJS.HmacSHA1(a, pm.environment.get("k"));';
        const lines = { from: 0, to: 8 };

        expect(translateScript(source, lines, new Set(['k'])).text).toBe(
            "mandor.crypto.hmac('sha1', '{{k}}', a);",
        );
    });
});

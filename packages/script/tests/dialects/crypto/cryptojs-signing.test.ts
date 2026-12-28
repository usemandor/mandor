import { describe, expect, it } from 'vitest';

import { hashed, signed } from '../../../src/dialects/crypto/cryptojs-signing.js';
import { translateScript } from '../../../src/dialects/translate-script.js';

function translated(source: string, secrets: readonly string[] = []): string {
    return translateScript(source, undefined, new Set(secrets)).text;
}

describe('the signatures of CryptoJS', () => {
    it('writes each hash and HMAC, the key ahead of the data', () => {
        expect(translated('CryptoJS.MD5(a); CryptoJS.SHA512("b" + c).toString();')).toBe(
            "mandor.crypto.hash('md5', a); mandor.crypto.hash('sha512', \"b\" + c).toString();",
        );
        expect(translated('const s = CryptoJS.HmacSHA256(data, key);')).toBe(
            "const s = mandor.crypto.hmac('sha256', key, data);",
        );
        expect([typeof hashed('md5'), typeof signed('md5')]).toEqual(['function', 'function']);
    });

    it('chains one signature as the key of the next', () => {
        expect(
            translated(
                'CryptoJS.HmacSHA256("c", CryptoJS.HmacSHA256("b", "a" + pm.variables.get("k")))',
                ['k'],
            ),
        ).toBe(
            'mandor.crypto.hmac(\'sha256\', mandor.crypto.hmac(\'sha256\', "a" + \'{{k}}\', "b"), "c")',
        );
    });

    it('leaves what would not sign the same, marked', () => {
        const sources = [
            'CryptoJS.SHA256(a, b);',
            'CryptoJS.SHA256(...a);',
            'CryptoJS.HmacSHA256(a);',
            'CryptoJS.SHA256(a).words;',
            'CryptoJS.SHA256(/* the body */ a);',
            'CryptoJS.HmacSHA256(a, pm.environment.get("k").trim());',
            'CryptoJS.AES.encrypt(a, b);',
            'CryptoJS.PBKDF2(a, b);',
            'CryptoJS.SHA256;',
            'CryptoJS.HmacSHA256;',
        ];

        for (const source of sources) {
            const { text, untranslated } = translateScript(source, undefined, new Set(['k']));

            expect(untranslated.map(({ dialect }) => dialect)).toContain('cryptojs');
            expect(text.startsWith(source.slice(0, 12))).toBe(true);
        }
    });

    it('writes what an argument is made of through names of its own', () => {
        expect(translated('CryptoJS.SHA256(rows.map((row) => row.id).join());', ['k'])).toBe(
            "mandor.crypto.hash('sha256', rows.map((row) => row.id).join());",
        );
    });

    it('leaves an HMAC whose value is read as CryptoJS alone gives it', () => {
        const source = 'CryptoJS.HmacSHA256(a, b).words;';

        expect(translated(source)).toBe(source);
    });
});

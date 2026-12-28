import { describe, expect, it } from 'vitest';

import {
    parsedBytes,
    parsedText,
    spelledAs,
    stringified,
} from '../../../src/dialects/crypto/cryptojs-encoding.js';
import { translateScript } from '../../../src/dialects/translate-script.js';

function translated(source: string): string {
    return translateScript(source).text;
}

const BASE64 = 'btoa(String.fromCharCode(...new TextEncoder().encode(';

describe('the encoders of CryptoJS', () => {
    it('reads a digest in the encoding asked, straight or through a name', () => {
        expect(translated('CryptoJS.SHA1(a).toString(CryptoJS.enc.Base64);')).toBe(
            "mandor.crypto.hash('sha1', a).base64;",
        );
        expect(translated('const d = CryptoJS.MD5(a); d.toString(CryptoJS.enc.Hex);')).toBe(
            "const d = mandor.crypto.hash('md5', a); d.hex;",
        );
        expect(translated('CryptoJS.enc.Base64url.stringify(CryptoJS.SHA256(a));')).toBe(
            "mandor.crypto.hash('sha256', a).base64url;",
        );
        expect([typeof spelledAs('hex'), typeof stringified('hex')]).toEqual([
            'function',
            'function',
        ]);
    });

    it('writes the base64 of a text as the web does', () => {
        expect(translated('CryptoJS.enc.Base64.stringify(CryptoJS.enc.Utf8.parse(a));')).toBe(
            `${BASE64}a)));`,
        );
        expect(translated('CryptoJS.enc.Utf8.parse(a).toString(CryptoJS.enc.Base64);')).toBe(
            `${BASE64}a)));`,
        );
    });

    it('writes parsed bytes where they are signed', () => {
        expect(translated('CryptoJS.HmacSHA256(a, CryptoJS.enc.Base64.parse(k));')).toBe(
            "mandor.crypto.hmac('sha256', Uint8Array.from(atob(k), (c) => c.charCodeAt(0)), a);",
        );
        expect(translated('CryptoJS.SHA256(CryptoJS.enc.Hex.parse(h));')).toBe(
            "mandor.crypto.hash('sha256', Uint8Array.from((h).match(/../g) ?? [], (h) => parseInt(h, 16)));",
        );
        expect([typeof parsedBytes('Hex'), typeof parsedText]).toEqual(['function', 'function']);
    });

    it('leaves what has no exact text for it', () => {
        const sources = [
            'send(CryptoJS.enc.Utf8.parse(a));',
            'send(CryptoJS.enc.Base64.parse(a));',
            'CryptoJS.enc.Hex.stringify(words);',
            'words.toString(CryptoJS.enc.Base64);',
            'CryptoJS.enc.Base64.stringify(CryptoJS.enc.Utf8.parse(pm.environment.get("k")));',
            'CryptoJS.SHA1(CryptoJS.enc.Base64.parse(pm.environment.get("k")));',
            'CryptoJS.enc.Latin1.parse(a);',
        ];

        for (const source of sources) {
            const { untranslated } = translateScript(source, undefined, new Set(['k']));

            expect(untranslated.map(({ dialect }) => dialect)).toContain('cryptojs');
        }
    });

    it('leaves an encoder used any other way', () => {
        const sources = [
            'const parse = CryptoJS.enc.Utf8.parse;',
            'const parse = CryptoJS.enc.Base64.parse;',
            'const write = CryptoJS.enc.Base64.stringify;',
            'CryptoJS.SHA1(CryptoJS.enc.Utf8.parse(pm.environment.get("k").trim()));',
            'CryptoJS.SHA1(CryptoJS.enc.Utf8.parse(/* the body */ a));',
            'CryptoJS.SHA1(CryptoJS.enc.Hex.parse(/* the key */ a));',
            'CryptoJS.enc.Base64.stringify(/* the digest */ CryptoJS.SHA1(a));',
            'CryptoJS.enc.Hex.stringify(CryptoJS.enc.Utf8.parse(a));',
            'const hex = CryptoJS.enc.Hex;',
            'words.toString(a, CryptoJS.enc.Hex);',
            'write(CryptoJS.enc.Hex);',
            'words.format(CryptoJS.enc.Hex);',
            'CryptoJS.enc.Hex();',
            'CryptoJS.SHA1(a).toString(/* as hex */ CryptoJS.enc.Hex);',
        ];

        for (const source of sources) {
            const { untranslated } = translateScript(source, undefined, new Set(['k']));

            expect(untranslated.map(({ dialect }) => dialect)).toContain('cryptojs');
        }
    });
});

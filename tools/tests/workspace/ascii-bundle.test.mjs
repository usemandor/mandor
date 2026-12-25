import { runInNewContext } from 'node:vm';

import { describe, expect, it } from 'vitest';

import { asciiBundle, asciiCode } from '../../workspace/ascii-bundle.mjs';

describe('a bundle written in ASCII (asciiBundle)', () => {
    it.each([
        ['a text', "'Añadir una colección…'"],
        ['a character of two units', "'listo 👉 ahí'"],
        ['a template', '`de ${1 + 1} págs. — 中文`'],
        ['an escape before the character', String.raw`'\é \\é \\\é'`],
        ['a comment', "/* C:\\… — así */ 'nada'"],
    ])('keeps what %s says', (_name, code) => {
        const ascii = asciiCode(code);

        expect(ascii).toMatch(/^[\0-\x7F]*$/u);
        expect(runInNewContext(ascii)).toBe(runInNewContext(code));
    });

    it('keeps what an expression matches, characters of two units included', () => {
        const code = "['a…b', 'ñ', '👉', 'n'].map((text) => /^(?:[👉ñ]|a…b)$/u.test(text)).join()";

        expect(runInNewContext(asciiCode(code))).toBe('true,true,true,false');
    });

    it('writes a text in ASCII as it came', () => {
        expect(asciiCode(String.raw`const path = 'C:\\repo';`)).toBe(
            String.raw`const path = 'C:\\repo';`,
        );
    });

    it('refuses a raw template it would change', () => {
        expect(() => asciiCode("const guest = String.raw`return '…';`;")).toThrow(
            "write it in ASCII: String.raw`return '…';`",
        );
    });

    it('rewrites every program of a build, after whatever else prints it, and no other file', () => {
        const { apply, generateBundle } = asciiBundle();
        const bundle = {
            'main.js': { type: 'chunk', code: "'ñ'" },
            'aviso.txt': { type: 'asset', source: 'ñ' },
        };

        generateBundle.handler({}, bundle);

        expect(bundle).toEqual({
            'main.js': { type: 'chunk', code: String.raw`'\u00f1'` },
            'aviso.txt': { type: 'asset', source: 'ñ' },
        });
        expect([apply, generateBundle.order]).toEqual(['build', 'post']);
    });
});

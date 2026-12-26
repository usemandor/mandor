import { describe, expect, it } from 'vitest';

import { docTextWith } from '../../src/doc/doc-text-with.js';

describe('writing the body of a doc', () => {
    it('keeps the front matter as it was', () => {
        const text = '---\n# la nota\nauthor: Ana\ntitle: Notas\n---\nViejo\n';

        expect(docTextWith(text, { body: 'Nuevo\n' })).toBe(
            '---\n# la nota\nauthor: Ana\ntitle: Notas\n---\nNuevo\n',
        );
    });

    it('writes a doc with no front matter as plain markdown', () => {
        expect(docTextWith('Viejo\n', { body: 'Nuevo\n' })).toBe('Nuevo\n');
    });

    it('keeps a block that is not front matter as part of what the body replaces', () => {
        expect(docTextWith('---\ntitle: [roto\n---\nViejo\n', { body: 'Nuevo\n' })).toBe('Nuevo\n');
    });
});

describe('writing a body that brings a header of its own', () => {
    const pasted = '---\nautor: ana\n---\nhola\n';

    /** The editor keeps the pasted header on screen, so the same whole text is saved again. */
    it('makes it the header of the doc, however many times it is saved', () => {
        const first = docTextWith('Viejo\n', { body: pasted });

        expect(first).toBe(pasted);
        expect(docTextWith(first, { body: pasted })).toBe(pasted);
    });

    it('lets it win over a header whose every key it keeps', () => {
        const whole = '---\ntitle: Nuevas\nautor: ana\n---\nhola\n';

        expect(docTextWith('---\ntitle: Notas\n---\nViejo\n', { body: whole })).toBe(whole);
    });

    it('keeps the header of the doc when the pasted one would lose a key of it', () => {
        const text = '---\ntitle: Guía\ntags: [a]\n---\nhola\n';
        const both = `---\ntitle: Guía\ntags: [a]\n---\n${pasted}`;

        expect(docTextWith(text, { body: pasted })).toBe(both);
        expect(docTextWith(both, { body: pasted })).toBe(both);
    });

    it('saves a body with two headers of its own the same way twice', () => {
        const stacked = '---\nautor: ana\n---\n---\nautor: eva\n---\nhola\n';

        expect(docTextWith('Viejo\n', { body: stacked })).toBe(stacked);
        expect(docTextWith(stacked, { body: stacked })).toBe(stacked);
    });

    it('tells apart two keys that are lists by what they hold', () => {
        const text = '---\n? [a, b]\n: uno\n---\nViejo\n';
        const other = '---\n? [a, c]\n: dos\n---\nhola\n';
        const same = '---\n? [a, b]\n: dos\n---\nhola\n';

        expect(docTextWith(text, { body: other })).toBe(`---\n? [a, b]\n: uno\n---\n${other}`);
        expect(docTextWith(text, { body: same })).toBe(same);
    });

    it('keeps the byte order mark of the file over the pasted header', () => {
        expect(docTextWith('\uFEFF---\nautor: eva\n---\nViejo\n', { body: pasted })).toBe(
            `\uFEFF${pasted}`,
        );
    });

    it('takes two rules at the top of a body for markdown, not for a header', () => {
        const text = '---\ntitle: Notas\n---\nViejo\n';

        expect(docTextWith(text, { body: '---\n---\nNuevo\n' })).toBe(
            '---\ntitle: Notas\n---\n---\n---\nNuevo\n',
        );
    });

    /** A doc that already has the two of them stays byte for byte where nothing is touched. */
    it('leaves alone a header the body already held on disk', () => {
        const text = `---\ntitle: Notas\n---\n${pasted}`;

        expect(docTextWith(text, { body: pasted })).toBe(text);
    });
});

describe('writing the title of a doc', () => {
    it('opens the front matter of a doc that had none, and keeps its body', () => {
        expect(docTextWith('# Hola\n', { title: 'Notas' })).toBe(
            '---\ntitle: Notas\n---\n# Hola\n',
        );
    });

    it('starts a doc from nothing with only its title', () => {
        expect(docTextWith('', { title: 'Notas' })).toBe('---\ntitle: Notas\n---\n');
    });

    it('replaces the title and keeps the other keys and the comments', () => {
        const text = '---\n# la nota\nauthor: Ana\ntitle: Notas\n---\nCuerpo\n';

        expect(docTextWith(text, { title: 'Ideas' })).toBe(
            '---\n# la nota\nauthor: Ana\ntitle: Ideas\n---\nCuerpo\n',
        );
    });

    it('adds the title to a front matter that had none', () => {
        expect(docTextWith('---\nauthor: Ana\n---\nCuerpo\n', { title: 'Notas' })).toBe(
            '---\nauthor: Ana\ntitle: Notas\n---\nCuerpo\n',
        );
    });

    it('quotes a title that yaml would read as something else', () => {
        const text = docTextWith('', { title: 'a: b' });

        expect(text).toBe('---\ntitle: "a: b"\n---\n');
    });

    it('writes title and body together', () => {
        expect(
            docTextWith('---\ntitle: Notas\n---\nViejo\n', { title: 'Ideas', body: 'Nuevo\n' }),
        ).toBe('---\ntitle: Ideas\n---\nNuevo\n');
    });

    it('keeps a byte order mark as the first thing of the file', () => {
        expect(docTextWith('\uFEFF---\ntitle: Uno\n---\nhola', { title: 'Dos' })).toBe(
            '\uFEFF---\ntitle: Dos\n---\nhola',
        );
        expect(docTextWith('\uFEFFhola', { title: 'Uno' })).toBe(
            '\uFEFF---\ntitle: Uno\n---\nhola',
        );
    });

    it('replaces a title written as a number with text', () => {
        expect(docTextWith('---\ntitle: 2024\n---\n', { title: '2025' })).toBe(
            '---\ntitle: "2025"\n---\n',
        );
    });

    it('changes nothing when the patch is empty', () => {
        const text = '---\ntitle: Notas\n---\nCuerpo\n';

        expect(docTextWith(text, {})).toBe(text);
    });
});

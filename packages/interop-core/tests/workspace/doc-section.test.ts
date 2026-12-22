import { describe, expect, it } from 'vitest';

import { docSectionOf } from '../../src/workspace/doc-section.js';

function section(title: string, ...lines: string[]): string {
    return docSectionOf({ title, body: lines.join('\n') }, 1);
}

describe('a doc as a section of a longer text', () => {
    it('says its title and, below, what it says', () => {
        expect(section('Primeros pasos', '', 'Pide una clave.', '')).toBe(
            '# Primeros pasos\n\nPide una clave.',
        );
    });

    it('is its title alone when the doc is empty', () => {
        expect(section('Errores', '', '')).toBe('# Errores');
    });

    it('says once a title the doc repeats at its top', () => {
        expect(section('Errores', '# Errores', '', 'Todos llevan un código.')).toBe(
            '# Errores\n\nTodos llevan un código.',
        );
        expect(section('Errores', 'Errores', '=======', '', 'Texto.')).toBe('# Errores\n\nTexto.');
    });

    it.each([
        ['Errores', '# **Errores**'],
        ['Get [x] y z', '# Get \\[x\\] y `z`'],
        ['Usa `npm`', '# Usa `npm`'],
        ['A & B', '# A &amp; B'],
        ['Uno Dos', 'Uno\\\nDos\n==='],
    ])('knows %j when the doc writes it as %j', (title, heading) => {
        expect(section(title, heading, '', 'Texto.')).toMatch(/^# .*\n\nTexto\.$/u);
    });

    it('keeps a title that says more than the title: where it leads', () => {
        expect(section('Errores', '# [Errores](https://a.test)')).toBe(
            '# Errores\n\n## [Errores](https://a.test)',
        );
        expect(section('Errores', '# [Errores][e]', '', '[e]: https://a.test')).toBe(
            '# Errores\n\n## [Errores](<https://a.test>)',
        );
    });

    it('keeps a first heading that is not the title, or not of the first level', () => {
        expect(section('Errores', '# Códigos')).toBe('# Errores\n\n## Códigos');
        expect(section('Errores', '## Errores')).toBe('# Errores\n\n## Errores');
        expect(section('Errores', '#', '', 'Texto.')).toBe('# Errores\n\n##\n\nTexto.');
    });

    it('takes every heading one level down when one would stand beside the title', () => {
        expect(section('Guía', '# Uno', '', '## Dos', '', '> # Citado', '', '###### Seis')).toBe(
            '# Guía\n\n## Uno\n\n### Dos\n\n> ## Citado\n\n###### Seis',
        );
    });

    it('leaves the headings where they are when none stands beside the title', () => {
        expect(section('Guía', '## Uno', '', '### Dos')).toBe('# Guía\n\n## Uno\n\n### Dos');
        expect(section('Guía', '# Guía', '', '## Uno')).toBe('# Guía\n\n## Uno');
    });

    it('writes an underlined heading with marks, which have a level for it', () => {
        expect(section('Guía', 'Uno', '===', '', 'Dos', '---', '', 'Texto.')).toBe(
            '# Guía\n\n## Uno\n\n### Dos\n\nTexto.',
        );
    });

    /** A comment of a shell starts like a heading: only a reader of Markdown tells them apart. */
    it('does not take for a heading a line of a block of code', () => {
        expect(section('Guía', '# Uno', '', '```sh', '# instala', 'npm i', '```')).toBe(
            '# Guía\n\n## Uno\n\n```sh\n# instala\nnpm i\n```',
        );
    });

    it('writes a title as a name, whatever marks it holds, on one line', () => {
        expect(section('Array<T> y  *otros*')).toBe('# Array\\<T> y \\*otros\\*');
        expect(section('Uno\nDos')).toBe('# Uno Dos');
    });
});

describe('the links of a doc that leaves', () => {
    it('keep their words and lose the address when they point at something of Mandor', () => {
        expect(
            section(
                'Guía',
                'Usa [**crear** cobro](mandor://mi-origen/pagos/item/a1) y [web](https://a.test).',
            ),
        ).toBe('# Guía\n\nUsa **crear** cobro y [web](https://a.test).');
        expect(
            section('Guía', 'Usa [crear][c].', '', '[c]: MANDOR://mi-origen/pagos/item/a1'),
        ).toBe('# Guía\n\nUsa crear.');
    });

    it('go whole when their address is all they say', () => {
        expect(section('Guía', 'Mira <mandor://mi-origen/x> y [](mandor://mi-origen/y).')).toBe(
            '# Guía\n\nMira  y .',
        );
    });

    it('carry their address where they are used, so two docs do not take each other’s', () => {
        expect(
            section(
                'Guía',
                'Lee [la norma][n], [n][] y [N].',
                '',
                '[n]: https://a.test/x "La \\"norma\\""',
                '[n]: https://otra.test',
            ),
        ).toBe(
            [
                '# Guía',
                '',
                'Lee [la norma](<https://a.test/x> "La \\"norma\\""), [n](<https://a.test/x> "La \\"norma\\"") y [N](<https://a.test/x> "La \\"norma\\"").',
            ].join('\n'),
        );
    });

    it('write a picture in its place too, with the words it has', () => {
        expect(section('Guía', '![un [mapa]][m] ![][m]', '', '[m]: <a b.png>')).toBe(
            '# Guía\n\n![un \\[mapa\\]](<a b.png>) ![](<a b.png>)',
        );
    });

    it('leave a reference nobody defines as it is written', () => {
        expect(section('Guía', 'Dicho y [suelto].')).toBe('# Guía\n\nDicho y [suelto].');
    });
});

describe('the footnotes of a doc', () => {
    it('go under the place of the doc, so the first of each doc is another', () => {
        const body = 'Dicho[^1].\n\n[^1]: Una nota.';

        expect(docSectionOf({ title: 'Guía', body }, 2)).toBe(
            '# Guía\n\nDicho[^2-1].\n\n[^2-1]: Una nota.',
        );
    });
});

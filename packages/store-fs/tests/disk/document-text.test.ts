import { describe, expect, it } from 'vitest';
import { Document, parseDocument } from 'yaml';

import { documentTextWith } from '../../src/disk/document-text.js';

const source = '# la carpeta\nname: Pedidos\ncolor: azul # de la otra app\n';

describe('the text of a document with changes in it', () => {
    it('sets a key and keeps comments and keys it does not know', () => {
        const text = documentTextWith(parseDocument(source), { name: 'Envíos' });

        expect(text).toBe('# la carpeta\nname: Envíos\ncolor: azul # de la otra app\n');
    });

    it('takes a key out when its change is undefined, and leaves a key not mentioned', () => {
        const text = documentTextWith(parseDocument(source), { color: undefined });

        expect(text).toContain('name: Pedidos');
        expect(text).not.toContain('color');
    });

    it('does not wrap a long value', () => {
        const long = 'palabra '.repeat(40).trim();
        const text = documentTextWith(parseDocument(source), { name: long });

        expect(text).toContain(`name: ${long}\n`);
    });

    /** An empty text can only be written in quotes; the value that replaces it owes them nothing. */
    it('writes a value plain over a key that was empty', () => {
        const text = documentTextWith(parseDocument('url: ""\nname: \'\'\n'), {
            url: 'wss://example.com/socket',
            name: 'Pedidos',
        });

        expect(text).toBe('url: wss://example.com/socket\nname: Pedidos\n');
    });

    it('keeps the quotes a person chose for a value that was not empty', () => {
        const text = documentTextWith(parseDocument("name: 'Pedidos'\n"), { name: 'Envíos' });

        expect(text).toBe("name: 'Envíos'\n");
    });
});

/** A file in the style the app writes, with what a person adds by hand: notes and quotes. */
const request = `# arriba
method: GET
headers:
  # lo pide el gateway
  - key: X-Uno
    value: "1"
    nota: mia
  - key: X-Dos # dos
    value: '2'

  # el último
  - key: X-Tres
    value: tres
auth:
  type: bearer # de equipo
  token: "{{token}}"
`;

type Row = { key: string; value: string; nota?: string };

const rows: Row[] = [
    { key: 'X-Uno', value: '1', nota: 'mia' },
    { key: 'X-Dos', value: '2' },
    { key: 'X-Tres', value: 'tres' },
];

const auth = { type: 'bearer', token: '{{token}}' };

function written(changes: Record<string, unknown>): string {
    return documentTextWith(parseDocument(request), changes);
}

describe('writing one field', () => {
    it('leaves every other byte as it was', () => {
        const text = written({ method: 'POST', headers: rows, auth });

        expect(text).toBe(request.replace('method: GET', 'method: POST'));
    });

    it('writes only the value that changed inside a list', () => {
        const headers = [rows[0], { key: 'X-Dos', value: 'otro' }, rows[2]];

        expect(written({ headers, auth })).toBe(request.replace("'2'", "'otro'"));
    });

    it('keeps the note of a row whose name changed where it stands', () => {
        const headers = [rows[0], { key: 'X-Otro', value: '2' }, rows[2]];

        expect(written({ headers })).toBe(request.replace('X-Dos', 'X-Otro'));
    });

    it('writes only the key that changed inside a map', () => {
        const text = written({ auth: { ...auth, token: 'abc' } });

        expect(text).toBe(request.replace('"{{token}}"', '"abc"'));
    });

    it('takes a row out without touching the notes of the others', () => {
        const text = written({ headers: [rows[0], rows[2]] });

        expect(text).toBe(request.replace("  - key: X-Dos # dos\n    value: '2'\n", ''));
    });

    it('moves a row with its notes', () => {
        const text = written({ headers: [rows[2], rows[0], rows[1]] });

        expect(text).toContain('# el último\n  - key: X-Tres\n    value: tres');
        expect(text).toContain("- key: X-Dos # dos\n    value: '2'");
    });

    it('adds a row and a key without rewriting what was there', () => {
        const headers = [...rows, { key: 'X-Cuatro', value: '4' }];
        const text = written({ headers, auth: { ...auth, extra: true } });

        expect(text).toBe(
            request
                .replace('value: tres\n', 'value: tres\n  - key: X-Cuatro\n    value: "4"\n')
                .concat('  extra: true\n'),
        );
    });

    /** As before: a row says what the change says, and nothing the change left out. */
    it('drops from a row the key the change no longer carries', () => {
        const headers = [{ key: 'X-Uno', value: '1' }, rows[1], rows[2]];

        expect(written({ headers })).toBe(request.replace('    nota: mia\n', ''));
    });

    it('fills a list that was empty as a block', () => {
        const text = documentTextWith(parseDocument('headers: []\n'), { headers: [rows[1]] });

        expect(text).toBe('headers:\n  - key: X-Dos\n    value: "2"\n');
    });
});

/** Block style, which a text of several lines is written in, gives its own spaces to the indent. */
describe('a text with nothing visible in it', () => {
    const BLANKS = [
        ' \n',
        '  ',
        '\n',
        ' \n\n',
        '\n ',
        '\t',
        '  \n  ',
        '\t\n\t',
        ' \n \n'.repeat(30),
        // Words that end in a line of spaces cannot go in a block either.
        `${'word \n\n \n'.repeat(8)}  `,
    ];
    const readBack = (text: string): unknown => parseDocument(text).toJS();

    it.each(BLANKS)('comes back as written under a new key: %j', (blank) => {
        const text = documentTextWith(parseDocument('name: a\n'), {
            body: blank,
            headers: [{ name: 'x', value: blank }],
        });

        expect(readBack(text)).toEqual({
            name: 'a',
            body: blank,
            headers: [{ name: 'x', value: blank }],
        });
    });

    it.each(BLANKS)('comes back as written over a text of several lines: %j', (blank) => {
        const document = parseDocument('body: |-\n  one\n  two\nrows:\n  - |-\n    a\n    b\n');
        const text = documentTextWith(document, { body: blank, rows: [blank] });

        expect(readBack(text)).toEqual({ body: blank, rows: [blank] });
    });

    it.each(BLANKS)('comes back as written in a file made new: %j', (blank) => {
        const text = documentTextWith(new Document({ body: blank }), {});

        expect(readBack(text)).toEqual({ body: blank });
    });
});

import { describe, expect, it } from 'vitest';

import { diffParts, type DiffPart } from '../../src/parts/diff-parts.js';
import type { FilePart } from '../../src/parts/file-part.js';

function part(name: string, ...texts: string[]): FilePart {
    return { name, lines: texts.map((text) => ({ text })) };
}

/** Each row as a diff spells it: the sign, the numbers of each side and the text. */
function spelled(parts: DiffPart[]): string[] {
    const signs = { same: ' ', removed: '-', added: '+' };

    return parts.flatMap(({ name, rows }) =>
        rows.map(
            (row) =>
                `${name} ${signs[row.kind]} ${String(row.before ?? '.')} ${String(row.after ?? '.')} ${row.line.text}`,
        ),
    );
}

describe('comparing two versions of a file by parts', () => {
    it('keeps the equal lines and numbers each side across the parts', () => {
        const before = [part('url', 'GET /a'), part('headers', 'A: 1', 'B: 2')];
        const after = [part('url', 'GET /a'), part('headers', 'A: 1', 'C: 3', 'B: 2')];

        expect(spelled(diffParts(before, after))).toEqual([
            'url   1 1 GET /a',
            'headers   2 2 A: 1',
            'headers + . 3 C: 3',
            'headers   3 4 B: 2',
        ]);
    });

    it('marks the words that differ between a line and the one that replaces it', () => {
        const [url] = diffParts(
            [part('url', 'url: https://qa.example.com')],
            [part('url', 'url: https://qa2.example.com')],
        );
        const [removed, added] = url?.rows ?? [];

        expect(removed?.line.text.slice(...(removed.mark ?? [0, 0]))).toBe('qa');
        expect(added?.line.text.slice(...(added.mark ?? [0, 0]))).toBe('qa2');
    });

    it('marks nothing when lines share no word or one run replaces more than another', () => {
        const [other] = diffParts([part('url', 'abc')], [part('url', 'xyz')]);
        const [longer] = diffParts([part('url', 'a 1')], [part('url', 'a 2', 'a 3')]);
        const rows = [...(other?.rows ?? []), ...(longer?.rows ?? [])];

        expect(rows.map((row) => row.mark)).toEqual(rows.map(() => undefined));
    });

    it('keeps a part only one side has where it sat', () => {
        const before = [part('name', 'x'), part('auth', 'type: basic'), part('body', 'b')];
        const after = [part('name', 'x'), part('body', 'b'), part('scripts', 's')];

        expect(diffParts(before, after).map((each) => each.name)).toEqual([
            'name',
            'auth',
            'body',
            'scripts',
        ]);
        expect(diffParts([part('gone', 'g')], []).map((each) => each.name)).toEqual(['gone']);
    });

    it('tells a secret line from a plain one of the same text', () => {
        const [variables] = diffParts(
            [part('variables', 'token')],
            [{ name: 'variables', lines: [{ text: 'token', secret: true }] }],
        );

        expect(variables?.rows.map((row) => row.kind)).toEqual(['removed', 'added']);
    });
});

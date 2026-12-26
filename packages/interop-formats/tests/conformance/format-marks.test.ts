import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ALL_FORMATS, WRITING_FORMATS } from './all-formats.js';

/** How far into a text its marks are looked for. */
const HEAD = 4096;

/** What a test expects of a format, not a document of it. */
const EXPECTED = '.held.json';

function marked(marks: readonly string[], text: string): boolean {
    return marks.some((mark) => text.slice(0, HEAD).includes(mark));
}

function documentsIn(folder: string): string[] {
    const dir = join(import.meta.dirname, '..', folder, 'fixtures');

    return readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && !entry.name.endsWith(EXPECTED))
        .map((entry) => join(dir, entry.name));
}

describe('the marks of a format', () => {
    it.each(ALL_FORMATS)(
        'are found near the top of every $folder example',
        ({ folder, format }) => {
            const unmarked = documentsIn(folder).filter(
                (path) => !marked(format.marks, readFileSync(path, 'utf8')),
            );

            expect(unmarked).toEqual([]);
        },
    );

    it.each(WRITING_FORMATS)('are found near the top of what $folder writes', async (entry) => {
        const { documentsOf, textOf } = await entry.format.load();
        const roots = entry.format.roots;
        // A format that reads a folder is told by its root, which is the file that carries a mark.
        const unmarked = documentsOf(entry.sample.data)
            .filter(({ path }) => roots === undefined || roots.includes(basename(path)))
            .filter(({ document }) => !marked(entry.format.marks, textOf(document)))
            .map(({ path }) => path);

        expect(unmarked).toEqual([]);
    });
});

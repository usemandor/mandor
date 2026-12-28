import { describe, expect, it } from 'vitest';

import { readDocLevel, writeDocLevel } from '../../src/doc/doc-level.js';
import { freshWorkspace, read, repo, WORKSPACE, write } from './docs-fixture.js';

freshWorkspace();

describe('the file of one level of docs', () => {
    it('keeps the comments and the keys it does not know when the order changes', async () => {
        await write('guias/folder.yaml', '# mine\nname: Guías\ncolor: red\n');

        await writeDocLevel(repo.root, WORKSPACE, 'guias', { order: ['a.md'] });

        expect(await read('guias/folder.yaml')).toBe(
            '# mine\nname: Guías\ncolor: red\norder:\n  - a.md\n',
        );
    });

    it('answers with no order when nobody can read it, and refuses to write over it', async () => {
        await write('docs.yaml', 'order: [a\n');

        await expect(readDocLevel(repo.root, WORKSPACE, '')).resolves.toEqual({ order: [] });
        await expect(writeDocLevel(repo.root, WORKSPACE, '', { order: [] })).rejects.toThrow(
            /Cannot read/,
        );
        expect(await read('docs.yaml')).toBe('order: [a\n');
    });
});

import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { docEntries } from '../../src/doc/doc-entries.js';
import { docsDir } from '../../src/index.js';
import { freshWorkspace, repo, WORKSPACE, write } from './docs-fixture.js';

freshWorkspace();

describe('what one directory of docs holds', () => {
    it('tells docs from folders, and leaves out what is neither', async () => {
        const docs = docsDir(repo.root, WORKSPACE);

        await write('guide.md', '# Guide');
        await write('notes.txt', 'plain');
        await write('guias/uno.md', '# Uno');
        await mkdir(join(docs, 'With Spaces'));
        await mkdir(join(docs, 'chapter.md'));

        await expect(docEntries(docs)).resolves.toEqual({
            docs: ['guide.md'],
            folders: ['guias'],
        });
    });
});

import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { commitPaths } from '../../src/repo/commit-paths.js';
import { lastChange } from '../../src/repo/last-change.js';
import { literally } from '../../src/repo/literally.js';
import { restoreFile } from '../../src/repo/restore-file.js';
import { stageFiles } from '../../src/repo/stage-files.js';
import { trackedUnder } from '../../src/repo/tracked-under.js';
import { unstagedParts } from '../../src/repo/unstaged-parts.js';
import { origins, read, saved, WS } from '../support/origin.js';

const origin = origins();

/** As patterns, the first of these names the second. */
const BRACKETS = `${WS}/docs/[a].md`;
const PLAIN = `${WS}/docs/a.md`;

async function edited(): Promise<string> {
    const { root } = await origin();

    await saved(root, { [BRACKETS]: 'brackets\n', [PLAIN]: 'plain\n' });

    return root;
}

/** Writes both files over, saving neither. */
async function dirty(root: string): Promise<void> {
    await writeFile(join(root, BRACKETS), 'brackets edited\n');
    await writeFile(join(root, PLAIN), 'plain edited\n');
}

describe('a path with brackets names that file and no other', () => {
    it('is told to git as no pattern', () => {
        expect(literally('[a].md')).toBe(':(literal)[a].md');
    });

    it('restores only the file it names', async () => {
        const root = await edited();

        await dirty(root);
        await restoreFile(root, BRACKETS);

        expect(await read(root, BRACKETS)).toBe('brackets\n');
        expect(await read(root, PLAIN)).toBe('plain edited\n');
    });

    it('stages only the file it names', async () => {
        const root = await edited();

        await dirty(root);
        await stageFiles(root, [BRACKETS]);

        expect(await run(['diff', '--cached', '--name-only'], root)).toBe(BRACKETS);
    });

    it('commits only the file it names', async () => {
        const root = await edited();

        await dirty(root);
        await commitPaths(root, [BRACKETS], 'edit brackets');

        expect(await run(['show', '--name-only', '--format=', 'HEAD'], root)).toBe(BRACKETS);
    });

    it('lists only what is under it', async () => {
        const root = await edited();

        await dirty(root);

        expect(await trackedUnder(root, [BRACKETS])).toEqual([BRACKETS]);
        expect((await unstagedParts(root, [BRACKETS])).flat()).toEqual([BRACKETS]);
    });

    it('answers when that file changed', async () => {
        const root = await edited();

        await run(['rm', '-q', '--', `:(literal)${BRACKETS}`], root);
        await run(['commit', '-q', '-m', 'gone'], root);

        expect(await lastChange(root, `${WS}/docs/?.md`)).toBeNull();
    });
});

import { access, readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { withPathspec } from '../../src/repo/with-pathspec.js';

/** What a call was given, and the file it was told to read, if any. */
type Called = { pathspec: string[]; file: string; listed: string };

async function calledWith(parts: string[][], fails = false): Promise<Called> {
    const called: Called = { pathspec: [], file: '', listed: '' };

    await withPathspec(parts, async (pathspec) => {
        const [first = ''] = pathspec;

        called.pathspec = pathspec;
        called.file = first.replace('--pathspec-from-file=', '');
        called.listed = first === '--' ? '' : await readFile(called.file, 'utf8');

        if (fails) {
            throw new Error('refused');
        }
    }).catch((error: unknown) => {
        expect(error).toEqual(new Error('refused'));
    });

    return called;
}

describe('the paths of one call of git', () => {
    it('go in the call when they fit in it', async () => {
        await expect(calledWith([['-odd.yaml', 'b.yaml']])).resolves.toMatchObject({
            pathspec: ['--', '-odd.yaml', 'b.yaml'],
        });
    });

    it('go in a file otherwise, whole and as they are written', async () => {
        const { pathspec, listed } = await calledWith([
            ['-odd.yaml', 'con espacio.yaml'],
            ['ñ.yaml'],
        ]);

        expect(pathspec).toEqual([expect.any(String), '--pathspec-file-nul']);
        expect(listed.split('\0')).toEqual(['-odd.yaml', 'con espacio.yaml', 'ñ.yaml']);
    });

    it('leave no file behind, not even when git refuses them', async () => {
        for (const fails of [false, true]) {
            const { file } = await calledWith([['a.yaml'], ['b.yaml']], fails);

            await expect(access(file)).rejects.toThrow('ENOENT');
        }
    });
});

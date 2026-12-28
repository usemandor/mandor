import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { currentBlobs } from '../../src/undo/current-blobs.js';
import { blobOf, COL, CREATE, origins, SHOW } from '../support/origin.js';

const origin = origins();

describe('the id of the text each file has on disk', () => {
    it('is the one git gives it once saved, and none for what is no file', async () => {
        const { root } = await origin();
        const folder = `${COL}/done.yaml`;

        await mkdir(join(root, folder));

        expect(await currentBlobs(root, [CREATE, `${COL}/gone.yaml`, folder])).toEqual(
            new Map([[CREATE, await blobOf(root, CREATE)]]),
        );
    });

    it('reads a text with CRLF as git would save it for that person', async () => {
        const { root } = await origin();
        const saved = await blobOf(root, SHOW);

        await run(['config', 'core.autocrlf', 'true'], root);
        await writeFile(join(root, SHOW), 'name: Ver pedido\r\nurl: https://api.test/orders/1\r\n');

        expect(await currentBlobs(root, [SHOW])).toEqual(new Map([[SHOW, saved]]));
    });

    it('keeps each id with its file over more paths than one call of git takes', async () => {
        const { root } = await origin();
        const paths = Array.from({ length: 200 }, (_, at) => `${'n'.repeat(90)}-${String(at)}.txt`);

        await Promise.all(paths.map((path) => writeFile(join(root, path), `${path}\n`)));

        const blobs = await currentBlobs(root, paths);
        const last = paths.at(-1) ?? '';

        expect(new Set(blobs.values()).size).toBe(200);
        expect(blobs.get(last)).toBe(await run(['hash-object', '--', last], root));
    });
});

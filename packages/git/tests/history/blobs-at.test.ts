import { describe, expect, it } from 'vitest';

import { blobsAt } from '../../src/history/blobs-at.js';
import { blobOf, CREATE, LAYOUT, origins, saved, SHOW, WS } from '../support/origin.js';

const origin = origins();

describe('the blobs of some paths in one change', () => {
    it('answers the text of that change and leaves out what was not there', async () => {
        const { root } = await origin();
        const before = await blobOf(root, CREATE);
        const id = await saved(root, { [CREATE]: 'name: Otra\n', [SHOW]: null });

        const blobs = await blobsAt(root, `${id}^`, [CREATE, CREATE, `${WS}/nothing.yaml`]);

        expect(blobs).toEqual(new Map([[CREATE, before]]));
        expect(await blobsAt(root, id, [SHOW])).toEqual(new Map());
    });

    it('reads a name with brackets as itself', async () => {
        const { root } = await origin();
        const path = `${WS}/docs/[a].md`;

        await saved(root, { [path]: 'one\n', [`${WS}/docs/a.md`]: 'two\n' });

        expect(await blobsAt(root, 'HEAD', [path])).toEqual(
            new Map([[path, await blobOf(root, path)]]),
        );
    });

    it('answers nothing for no paths, not the whole tree', async () => {
        const { root } = await origin();

        expect(Object.keys(LAYOUT)).toContain(CREATE);
        expect(await blobsAt(root, 'HEAD', [])).toEqual(new Map());
    });
});

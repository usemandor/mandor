import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { trackedAndNew } from '../../src/repo/tracked-and-new.js';
import { COL, CREATE, origins, saved, SHOW, WS } from '../support/origin.js';

const origin = origins();

describe('the files on disk under some places', () => {
    it('lists the saved and the unsaved ones, not the deleted or the ignored', async () => {
        const { root } = await origin();
        const draft = `${COL}/draft.yaml`;

        await writeFile(join(root, draft), 'name: Borrador\n');
        await writeFile(join(root, `${COL}/scratch.tmp`), 'x\n');
        await writeFile(join(root, '.git/info/exclude'), '*.tmp\n');
        await rm(join(root, SHOW));

        expect((await trackedAndNew(root, [COL])).toSorted()).toEqual(
            [`${COL}/collection.yaml`, CREATE, draft].toSorted(),
        );
    });

    it('reads a place with brackets as itself', async () => {
        const { root } = await origin();

        await saved(root, {
            [`${WS}/docs/[a]/one.md`]: '1\n',
            [`${WS}/docs/a/two.md`]: '2\n',
        });

        expect(await trackedAndNew(root, [`${WS}/docs/[a]`])).toEqual([`${WS}/docs/[a]/one.md`]);
    });

    it('lists nothing for no places, not the whole repo', async () => {
        const { root } = await origin();

        expect(await trackedAndNew(root, [])).toEqual([]);
    });
});

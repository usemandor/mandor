import { describe, expect, it } from 'vitest';

import { deletionsOf } from '../../src/undo/deletions-of.js';
import { COL, CREATE, GUIDE, LIVE, origins, QA, saved, SHOW, WS } from '../support/origin.js';

const origin = origins();

const here = { workspaceId: 'shop' };

describe('the changes that deleted something', () => {
    it('finds each thing by what the window knows of it', async () => {
        const { root } = await origin();
        const request = await saved(root, { [SHOW]: null });
        const rest = await saved(root, { [QA]: null, [LIVE]: null, [GUIDE]: null });

        const found = await deletionsOf(root, [
            { area: 'collections', ...here, path: 'orders/show' },
            { area: 'environment', ...here, id: 'qa' },
            { area: 'connection', ...here, id: 'live' },
            { area: 'doc', ...here, name: 'guide.md' },
        ]);

        expect([...found.keys()]).toEqual([request, rest]);
        expect(found.get(request)).toEqual([SHOW]);
        expect(found.get(rest)).toEqual([QA, LIVE, GUIDE]);
    });

    it('finds a collection and a workspace by their own file', async () => {
        const { root } = await origin();
        const collection = await saved(root, { [`${COL}/`]: null });
        const workspace = await saved(root, { [`${WS}/`]: null });

        const found = await deletionsOf(root, [
            { area: 'collections', ...here, path: 'orders' },
            { area: 'workspace', ...here },
        ]);

        expect(found.get(collection)).toEqual([`${COL}/collection.yaml`]);
        expect(found.get(workspace)).toEqual([`${WS}/workspace.yaml`]);
    });

    it('finds what emptying the whole origin took', async () => {
        const { root } = await origin();
        const id = await saved(root, { 'workspaces/': null, 'mandor.yaml': 'workspaces: []\n' });

        const found = await deletionsOf(root, [{ area: 'repo' }]);

        expect(found).toEqual(new Map([[id, [`${WS}/workspace.yaml`]]]));
    });

    it('reads a doc name with brackets as it is written', async () => {
        const { root } = await origin();
        const path = `${WS}/docs/[draft].md`;

        await saved(root, { [path]: '# Draft\n' });

        const id = await saved(root, { [path]: null });
        const found = await deletionsOf(root, [{ area: 'doc', ...here, name: '[draft].md' }]);

        expect(found.get(id)).toEqual([path]);
    });

    it('answers nothing for what was never deleted', async () => {
        const { root } = await origin();

        expect(await deletionsOf(root, [{ area: 'collections', ...here, path: CREATE }])).toEqual(
            new Map(),
        );
    });
});

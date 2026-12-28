import { describe, expect, it } from 'vitest';

import { undoScope } from '../../src/undo/undo-scope.js';
import { COL, origins, QA, SHOW, saved, WS } from '../support/origin.js';

const origin = origins();

describe('the scope of taking a change back', () => {
    it('names the file, its containers and what keeps their order', async () => {
        const { root } = await origin();
        const id = await saved(root, { [SHOW]: null });
        const scope = await undoScope(root, id);

        expect(scope?.kind).toBe('restore');
        expect(scope?.places).toContain(SHOW);
        expect(scope?.places).toContain(`${COL}/collection.yaml`);
    });

    it('names an environment and its workspace, which no list orders', async () => {
        const { root } = await origin();
        const id = await saved(root, { [QA]: null });

        expect((await undoScope(root, id))?.places).toEqual([
            QA,
            `${WS}/workspace.yaml`,
            'mandor.yaml',
        ]);
    });

    it('reverts an edit and knows nothing of an id the repo lacks', async () => {
        const { root } = await origin();
        const id = await saved(root, { [SHOW]: 'name: Ver\n' });

        expect(await undoScope(root, id, [SHOW])).toMatchObject({ kind: 'revert' });
        expect(await undoScope(root, '0'.repeat(40))).toBeNull();
    });
});

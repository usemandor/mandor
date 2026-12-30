import { collectionStore, exampleResource } from '@mandor/collections';
import { selectOpenResources, shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it } from 'vitest';

import { addExample } from '../../../../src/renderer/features/requests/lib/add-example.js';
import { disk, ITEM, OWN } from '../../support/shared-example.js';

beforeEach(() => {
    collectionStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
});

describe('one more example on a request', () => {
    it('takes a name no other has and opens in a tab of its own', async () => {
        const read = disk({ crear: [OWN] });

        await expect(addExample(ITEM, OWN)).resolves.toMatchObject({ written: true });

        const [first, second] = read('crear').map(({ name }) => name);

        expect(first).toBe(OWN.name);
        expect(second).not.toBe(OWN.name);
        expect(selectOpenResources(shellStore.getState())).toEqual([
            exampleResource('Local', 'local', 'crear', second ?? ''),
        ]);
    });

    it('writes and opens nothing for a request that is not saved', async () => {
        const read = disk({ crear: [OWN] });

        await expect(addExample('mandor://local/local/loose/1', OWN)).resolves.toMatchObject({
            written: false,
        });

        expect(read('crear')).toEqual([OWN]);
        expect(selectOpenResources(shellStore.getState())).toEqual([]);
    });
});

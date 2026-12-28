import { itemResource } from '@mandor/collections';
import { success, type Result } from '@mandor/ipc';
import { REQUEST_ITEM_KIND } from '@mandor/schema';
import { followWrite, shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { writeExampleParts } from '../../../../src/renderer/features/requests/lib/write-example-parts.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';

const ITEM = itemResource('Local', 'local', 'shop/pedido');

const FILE = {
    kind: REQUEST_ITEM_KIND,
    method: 'GET',
    name: 'pedido',
    url: '',
};

describe('an example waiting its turn while its request is moved', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        requestsStore.getState().reset();
        shellStore.getState().reset();
        shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
        shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
        vi.spyOn(window.mandor.collections, 'tree').mockResolvedValue(success([]));
    });

    it('is written where the request is when its turn comes', async () => {
        const first = Promise.withResolvers<Result<typeof FILE>>();
        const readItem = vi
            .spyOn(window.mandor.collections, 'readItem')
            .mockReturnValueOnce(first.promise)
            .mockResolvedValue(success(FILE));
        const writeItem = vi
            .spyOn(window.mandor.collections, 'writeItem')
            .mockResolvedValue(success({}));
        const keep = () => writeExampleParts(ITEM, (parts) => parts);
        const one = keep();
        const two = keep();

        await vi.waitFor(() => {
            expect(readItem).toHaveBeenCalled();
        });

        // The request is moved, and main answers, while the first change is still reading.
        followWrite({
            workspaceId: 'local',
            holdsUp: () => false,
            pathAfter: (path) => path,
            move: {
                movedTo: (path) => (path === 'shop/pedido' ? 'lists/pedido' : path),
                isLeftAt: () => false,
            },
        })(true);
        first.resolve(success(FILE));
        await Promise.all([one, two]);

        expect(readItem.mock.calls.map(([asked]) => asked.path)).toEqual([
            'shop/pedido',
            'lists/pedido',
        ]);
        expect(writeItem.mock.calls.map(([asked]) => asked.path)).toEqual([
            'lists/pedido',
            'lists/pedido',
        ]);
    });
});

import { failure, success } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { onItemWritten } from '../../../src/renderer/composer/item-written.js';
import { rewriteItem } from '../../../src/renderer/composer/rewrite-item.js';

const readItem = vi.spyOn(asyncBridge.collections, 'readItem');
const writeItem = vi.spyOn(asyncBridge.collections, 'writeItem');

const RESOURCE = 'mandor://local/events/item/message/saludo';
const FOLDER = 'mandor://local/events/folder/pedidos/altas';

beforeEach(() => {
    readItem.mockReset().mockResolvedValue(success({ kind: 'message', name: 'saludo' }));
    writeItem.mockReset().mockResolvedValue(success({}));
});

describe('rewriting the item a composer came from', () => {
    it('writes back what was read with only what the composer owns changed', async () => {
        const said = await rewriteItem(RESOURCE, (current) => ({ ...current, payload: 'nuevo' }));

        expect(said).toBeNull();
        expect(writeItem).toHaveBeenCalledWith({
            fields: { kind: 'message', name: 'saludo', payload: 'nuevo' },
            path: 'message/saludo',
            workspaceId: 'events',
        });
    });

    it('says the file could not be read when the resource has no file behind it', async () => {
        expect(await rewriteItem(FOLDER, (current) => current)).toBe('fs-read');
        expect(readItem).not.toHaveBeenCalled();
    });

    it('says why the file could not be read and writes nothing', async () => {
        readItem.mockResolvedValue(failure('fs-read', 'gone'));

        expect(await rewriteItem(RESOURCE, (current) => current)).toBe('fs-read');
        expect(writeItem).not.toHaveBeenCalled();
    });

    it('says a connection wrote the item, and says nothing when the write is refused', async () => {
        const heard = vi.fn();
        const stop = onItemWritten(heard);

        await rewriteItem(RESOURCE, (current) => current);
        writeItem.mockResolvedValue(failure('fs-write', 'locked'));
        await rewriteItem(RESOURCE, (current) => current);
        stop();

        expect(heard.mock.calls).toEqual([[RESOURCE, 'connection']]);
    });

    it('says why the file could not be written', async () => {
        writeItem.mockResolvedValue(failure('fs-write', 'locked'));

        expect(await rewriteItem(RESOURCE, (current) => current)).toBe('fs-write');
    });
});

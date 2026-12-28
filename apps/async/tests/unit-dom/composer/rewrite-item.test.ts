import { failure, success } from '@mandor/ipc';
import { createPendingWrites, followWrite } from '@mandor/shell';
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

    /** Landing after the save, what a tab was still writing would put the old text back. */
    it('lets what a tab still waits to write go first', async () => {
        const said: string[] = [];
        const pending = createPendingWrites<string, string>((_, value) => {
            said.push(value);

            return Promise.resolve();
        });

        readItem.mockImplementation(() => {
            said.push('read');

            return Promise.resolve(success({ kind: 'message', name: 'saludo' }));
        });
        pending.schedule(RESOURCE, 'tab');
        await rewriteItem(RESOURCE, (current) => current);

        expect(said).toEqual(['tab', 'read']);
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

    it('writes where the item went when it was moved while it was read', async () => {
        const moved = 'archivo/saludo';

        readItem.mockImplementation(() => {
            followWrite({
                workspaceId: 'events',
                holdsUp: () => false,
                pathAfter: (path) => path,
                move: {
                    movedTo: (path) => (path === 'message/saludo' ? moved : path),
                    isLeftAt: () => false,
                },
            })(true);

            return Promise.resolve(success({ kind: 'message', name: 'saludo' }));
        });

        await rewriteItem(RESOURCE, (current) => current);

        expect(writeItem).toHaveBeenCalledWith(expect.objectContaining({ path: moved }));
    });

    it('says why the file could not be written', async () => {
        writeItem.mockResolvedValue(failure('fs-write', 'locked'));

        expect(await rewriteItem(RESOURCE, (current) => current)).toBe('fs-write');
    });
});

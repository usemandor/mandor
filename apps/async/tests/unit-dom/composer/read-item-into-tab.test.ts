import { failure, ROOT_GROUP_ID, success } from '@mandor/ipc';
import { selectActiveTabId, shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { readItemIntoTab } from '../../../src/renderer/composer/read-item-into-tab.js';

const readItem = vi.spyOn(asyncBridge.collections, 'readItem');

const INPUT = {
    connectionId: 'alpha',
    name: 'saludo',
    path: 'message/saludo',
    resource: 'mandor://local/events/item/message/saludo',
    workspaceId: 'events',
};

beforeEach(() => {
    shellStore.getState().reset();
    readItem.mockReset().mockResolvedValue(success({ kind: 'message', name: 'saludo' }));
});

describe('reading an item into the tab of a connection', () => {
    it('brings the tab to the front and hands over what the file held', async () => {
        const place = vi.fn().mockResolvedValue(null);

        shellStore
            .getState()
            .openTab(ROOT_GROUP_ID, { id: 'beta', kind: 'connection', resource: 'x' });
        shellStore
            .getState()
            .openTab(ROOT_GROUP_ID, { id: 'alpha', kind: 'connection', resource: 'y' });
        shellStore.getState().setActiveTab(ROOT_GROUP_ID, 'beta');
        await expect(readItemIntoTab(INPUT, place)).resolves.toBeNull();

        expect(selectActiveTabId(shellStore.getState())).toBe('alpha');
        expect(place).toHaveBeenCalledWith({ kind: 'message', name: 'saludo' });
    });

    it('answers why what was handed over could not be placed', async () => {
        shellStore
            .getState()
            .openTab(ROOT_GROUP_ID, { id: 'alpha', kind: 'connection', resource: 'y' });

        await expect(readItemIntoTab(INPUT, () => Promise.resolve('fs-read'))).resolves.toBe(
            'fs-read',
        );
    });

    it('answers the fault of a file it could not read, and hands over nothing', async () => {
        const place = vi.fn();

        readItem.mockResolvedValue(failure('fs-read', 'gone'));
        shellStore
            .getState()
            .openTab(ROOT_GROUP_ID, { id: 'alpha', kind: 'connection', resource: 'y' });

        await expect(readItemIntoTab(INPUT, place)).resolves.toBe('fs-read');
        expect(place).not.toHaveBeenCalled();
    });

    it('fills nothing when the tab closed while the file was being read', async () => {
        const place = vi.fn();

        await readItemIntoTab(INPUT, place);

        expect(place).not.toHaveBeenCalled();
    });
});

import { success } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { reloadReadItem } from '../../../src/renderer/composer/reload-read-item.js';
import { messagesStore } from '../../../src/renderer/features/messages/messages-store.js';

const SALUDO = 'mandor://local/events/item/saludo';

const readItem = vi.spyOn(asyncBridge.collections, 'readItem');

beforeEach(() => {
    messagesStore.getState().reset();
    readItem
        .mockReset()
        .mockResolvedValue(success({ kind: 'message', name: 'saludo', payload: 'buenas' }));
});

describe('the tab of an item a connection wrote', () => {
    it('reads it again when it had read it, and not otherwise', async () => {
        await reloadReadItem(SALUDO);

        expect(readItem).not.toHaveBeenCalled();

        messagesStore.getState().setMessage(SALUDO, {
            kind: 'message',
            name: 'saludo',
            payload: 'hola',
            payloadType: 'text',
        });
        await reloadReadItem(SALUDO);

        expect(messagesStore.getState().messages[SALUDO]?.payload).toBe('buenas');
    });
});

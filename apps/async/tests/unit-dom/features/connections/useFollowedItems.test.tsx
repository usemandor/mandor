import { success } from '@mandor/ipc';
import { windowBridge } from '@mandor/ipc/testing';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../src/renderer/app/async-bridge.js';
import { tellItemWritten } from '../../../../src/renderer/composer/item-written.js';
import { composerEventsStore } from '../../../../src/renderer/events/composer-events-store.js';
import { useFollowedItems } from '../../../../src/renderer/features/connections/hooks/useFollowedItems.js';
import { messagesStore } from '../../../../src/renderer/features/messages/messages-store.js';

const SALUDO = 'mandor://local/events/item/saludo';

const readItem = vi.spyOn(asyncBridge.collections, 'readItem');

function payload(): string | undefined {
    return composerEventsStore.getState().byConnection['alpha']?.payload;
}

beforeEach(() => {
    composerEventsStore.getState().reset();
    messagesStore.getState().reset();
    composerEventsStore.getState().select('alpha', {
        event: '',
        eventName: 'saludo',
        eventResource: SALUDO,
        payload: 'hola',
        payloadType: 'text',
        schema: '',
    });
    messagesStore.getState().setMessage(SALUDO, {
        kind: 'message',
        name: 'saludo',
        payload: 'hola',
        payloadType: 'text',
    });
    readItem
        .mockReset()
        .mockResolvedValue(success({ kind: 'message', name: 'saludo', payload: 'buenas' }));
});

afterEach(cleanup);

describe('an item open in two places (useFollowedItems)', () => {
    it('shows on the connection what was written in its tab, read once', async () => {
        renderHook(useFollowedItems);

        await act(async () => {
            tellItemWritten(SALUDO, 'tab');
            await Promise.resolve();
        });

        await waitFor(() => {
            expect(payload()).toBe('buenas');
        });
        expect(readItem).toHaveBeenCalledTimes(1);
    });

    it('shows in its tab what a connection wrote', async () => {
        renderHook(useFollowedItems);

        await act(async () => {
            tellItemWritten(SALUDO, 'connection');
            await Promise.resolve();
        });

        await waitFor(() => {
            expect(messagesStore.getState().messages[SALUDO]?.payload).toBe('buenas');
        });
    });

    it('follows a change made on disk without the window, and stops with the window', async () => {
        const hook = renderHook(useFollowedItems);
        const change = {
            changes: [{ area: 'collections' as const, path: 'saludo', workspaceId: 'events' }],
        };

        await act(async () => {
            windowBridge().emitRepoChanged(change);
            await Promise.resolve();
        });
        await waitFor(() => {
            expect(payload()).toBe('buenas');
        });

        hook.unmount();
        readItem.mockClear();
        windowBridge().emitRepoChanged(change);
        tellItemWritten(SALUDO, 'tab');

        expect(readItem).not.toHaveBeenCalled();
    });
});

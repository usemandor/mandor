import { failure, success } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { followChangedItems, followItem } from '../../../src/renderer/composer/follow-item.js';
import { composerEventsStore } from '../../../src/renderer/events/composer-events-store.js';
import { operationComposerStore } from '../../../src/renderer/operation-composer/operation-composer-store.js';

const SALUDO = 'mandor://local/events/item/saludo';
const TICK = 'mandor://local/events/item/tick';

const readItem = vi.spyOn(asyncBridge.collections, 'readItem');

function mount(connectionId: string): void {
    composerEventsStore.getState().select(connectionId, {
        event: '',
        eventName: 'saludo',
        eventResource: SALUDO,
        payload: 'hola',
        payloadType: 'text',
        schema: '',
    });
}

function payloadOf(connectionId: string): string | undefined {
    return composerEventsStore.getState().byConnection[connectionId]?.payload;
}

beforeEach(() => {
    composerEventsStore.getState().reset();
    operationComposerStore.getState().reset();
    readItem
        .mockReset()
        .mockResolvedValue(success({ kind: 'message', name: 'saludo', payload: 'buenas' }));
});

describe('a mounted item that follows its file', () => {
    it('shows the new content on every connection with nothing written over it', async () => {
        mount('alpha');
        mount('beta');
        mount('gamma');
        composerEventsStore.getState().setPayload('gamma', 'a medias');

        await followItem(SALUDO);

        expect(payloadOf('alpha')).toBe('buenas');
        expect(payloadOf('beta')).toBe('buenas');
        expect(payloadOf('gamma')).toBe('a medias');
    });

    it('empties the clean connections of a message that became another type', async () => {
        readItem.mockResolvedValue(success({ kind: 'socketio', name: 'saludo', payload: 'hola' }));
        mount('alpha');
        mount('beta');
        composerEventsStore.getState().setPayload('beta', 'a medias');

        await followItem(SALUDO);

        expect(composerEventsStore.getState().byConnection['alpha']).toBeUndefined();
        expect(payloadOf('beta')).toBe('a medias');
    });

    it('empties them too when no connection sends what the file became', async () => {
        readItem.mockResolvedValue(success({ kind: 'request', name: 'saludo', method: 'GET' }));
        mount('alpha');

        await followItem(SALUDO);

        expect(composerEventsStore.getState().byConnection['alpha']).toBeUndefined();
    });

    it('keeps what it shows when the file cannot be read, as when it was deleted', async () => {
        readItem.mockResolvedValue(failure('fs-read', 'gone'));
        mount('alpha');

        await followItem(SALUDO);

        expect(payloadOf('alpha')).toBe('hola');
    });

    it('reads nothing for an item no connection holds, nor for free text', async () => {
        operationComposerStore.getState().setGraphql('alpha', { query: '{ a }', variables: '' });

        await followItem(SALUDO);
        await followItem('');

        expect(readItem).not.toHaveBeenCalled();
    });

    it('follows an operation as well as a message', async () => {
        readItem.mockResolvedValue(
            success({ graphql: { query: '{ b }' }, kind: 'operation', name: 'tick' }),
        );
        operationComposerStore.getState().select('alpha', {
            graphql: { query: '{ a }', variables: '' },
            name: 'tick',
            resource: TICK,
        });

        await followItem(TICK);

        expect(operationComposerStore.getState().byConnection['alpha']?.graphql.query).toBe(
            '{ b }',
        );
    });

    it('reads again only the mounted items among what changed on disk', async () => {
        mount('alpha');

        await followChangedItems([
            { area: 'collections', path: 'otro', workspaceId: 'events' },
            { area: 'repo' },
        ]);

        expect(readItem).not.toHaveBeenCalled();

        await followChangedItems([{ area: 'collections', path: 'saludo', workspaceId: 'events' }]);

        expect(payloadOf('alpha')).toBe('buenas');
    });
});

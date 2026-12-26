import { success } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { composerEventsStore } from '../../../../../src/renderer/events/composer-events-store.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/connections-store.js';
import {
    composedItem,
    composerAsks,
    composerHoldsUnsaved,
    saveComposed,
    subscribeComposedItems,
} from '../../../../../src/renderer/features/connections/lib/composed-item.js';
import { operationComposerStore } from '../../../../../src/renderer/operation-composer/operation-composer-store.js';
import { fakeConnection } from '../support/fake-connections.js';
import { markComposerSaved } from '../../../support/mark-composer-saved.js';

const EVENT = 'mandor://demo/events/item/message/saludo';
const OPERATION = 'mandor://demo/events/item/operation/tick';
const BLOCK = { query: '{ a }', variables: '' };

function holdEvent(): void {
    composerEventsStore.getState().select('alpha', {
        event: '',
        eventName: 'Saludo',
        eventResource: EVENT,
        payload: 'hola',
        payloadType: 'json',
        schema: '',
    });
}

function holdOperation(): void {
    operationComposerStore
        .getState()
        .select('alpha', { graphql: BLOCK, name: 'Tick', resource: OPERATION });
}

function dial(transport: 'graphql' | 'websocket'): void {
    connectionsStore
        .getState()
        .upsertConnection({ ...fakeConnection('alpha', 'Gateway'), transport });
}

beforeEach(() => {
    composerEventsStore.getState().reset();
    operationComposerStore.getState().reset();
    connectionsStore.getState().reset();
    dial('websocket');
});

describe('what a connection tab holds inside, message or operation', () => {
    it('is the one its transport sends, and nothing while it holds only the other', () => {
        expect(composedItem('alpha')).toBeNull();

        holdOperation();

        expect(composedItem('alpha')).toBeNull();

        holdEvent();

        expect(composedItem('alpha')).toBe(EVENT);

        dial('graphql');

        expect(composedItem('alpha')).toBe(OPERATION);
    });

    it('hears either composer change, and neither once let go', () => {
        const onChange = vi.fn();
        const stop = subscribeComposedItems(onChange);

        holdEvent();
        holdOperation();

        expect(onChange).toHaveBeenCalledTimes(2);

        stop();
        composerEventsStore.getState().clear('alpha');
        operationComposerStore.getState().clear('alpha');

        expect(onChange).toHaveBeenCalledTimes(2);
    });

    it('holds an unsaved edit when either composer does', () => {
        holdOperation();

        expect(composerHoldsUnsaved('alpha')).toBe(false);

        operationComposerStore.getState().setGraphql('alpha', { ...BLOCK, query: '{ b }' });

        expect(composerHoldsUnsaved('alpha')).toBe(true);

        markComposerSaved(operationComposerStore, 'alpha');
        holdEvent();
        composerEventsStore.getState().setPayload('alpha', 'adiós');

        expect(composerHoldsUnsaved('alpha')).toBe(true);
    });

    it('asks on close once per composer with something to lose, the hidden one too', () => {
        holdEvent();
        holdOperation();

        expect(composerAsks('alpha')).toEqual([]);

        composerEventsStore.getState().setPayload('alpha', 'adiós');
        operationComposerStore.getState().setGraphql('alpha', { ...BLOCK, query: '{ b }' });

        expect(composerAsks('alpha')).toHaveLength(2);
    });

    it('saves into its file what the transport of the connection has mounted', async () => {
        const readItem = vi
            .spyOn(asyncBridge.collections, 'readItem')
            .mockResolvedValue(success({ kind: 'operation', name: 'tick' }));
        const writeItem = vi
            .spyOn(asyncBridge.collections, 'writeItem')
            .mockResolvedValue(success({}));

        holdOperation();
        operationComposerStore.getState().setGraphql('alpha', { ...BLOCK, query: '{ b }' });
        holdEvent();
        composerEventsStore.getState().setPayload('alpha', 'adiós');

        expect(await saveComposed('alpha')).toBeNull();
        expect(writeItem).toHaveBeenCalledTimes(1);

        dial('graphql');

        expect(await saveComposed('alpha')).toBeNull();
        expect(writeItem).toHaveBeenCalledTimes(2);
        expect(composerHoldsUnsaved('alpha')).toBe(false);

        readItem.mockRestore();
        writeItem.mockRestore();
    });
});

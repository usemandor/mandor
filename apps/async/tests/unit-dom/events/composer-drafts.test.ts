import { ROOT_GROUP_ID, success } from '@mandor/ipc';
import { shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import {
    composerEventsStore,
    grpcComposerStore,
    MESSAGE_STORES,
    mqttComposerStore,
    socketIoComposerStore,
} from '../../../src/renderer/events/composer-events-store.js';
import { registerComposerDrafts } from '../../../src/renderer/events/composer-drafts.js';
import { operationComposerStore } from '../../../src/renderer/operation-composer/operation-composer-store.js';

const RESOURCE = 'mandor://local/events/item/message/saludo';

const DRAFT = {
    dirty: true,
    event: '',
    eventName: 'Pedido creado',
    eventResource: RESOURCE,
    payload: '{ "borrador": true }',
    payloadType: 'json',
    schema: '',
};

function connectionTab(id: string): void {
    shellStore.getState().openTab(ROOT_GROUP_ID, {
        id,
        kind: 'connection',
        resource: `mandor://local/connection/${id}`,
    });
}

beforeEach(() => {
    shellStore.getState().reset();
    composerEventsStore.getState().reset();
    operationComposerStore.getState().reset();
});

describe('the draft a composer is left with', () => {
    it('is laid down on the session as the composer changes', () => {
        const stop = registerComposerDrafts();

        connectionTab('alpha');

        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'saludo',
            eventResource: RESOURCE,
            payload: 'hola',
            payloadType: 'json',
            schema: '',
        });

        expect(shellStore.getState().tabState['alpha']).toMatchObject({
            eventName: 'saludo',
            payload: 'hola',
        });

        stop();
    });

    it('lets the draft go when the tab closes, so the connection reopens empty', () => {
        const stop = registerComposerDrafts();

        connectionTab('alpha');

        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'saludo',
            eventResource: RESOURCE,
            payload: 'hola',
            payloadType: 'json',
            schema: '',
        });
        composerEventsStore.getState().clear('alpha');

        expect(shellStore.getState().tabState['alpha']).toBeUndefined();

        stop();
    });

    it('comes back with the app, dirty flag included, when a session lands', () => {
        const stop = registerComposerDrafts();

        shellStore.setState({ tabState: { alpha: DRAFT } });

        expect(composerEventsStore.getState().byConnection['alpha']).toEqual(DRAFT);

        stop();
    });

    /** The file may have changed while the window was closed. */
    it('brings a draft with nothing written over it up to its file', async () => {
        const readItem = vi
            .spyOn(asyncBridge.collections, 'readItem')
            .mockResolvedValue(success({ kind: 'message', name: 'saludo', payload: 'buenas' }));
        const stop = registerComposerDrafts();

        shellStore.setState({ tabState: { alpha: { ...DRAFT, dirty: false } } });

        await vi.waitFor(() => {
            expect(composerEventsStore.getState().byConnection['alpha']?.payload).toBe('buenas');
        });

        stop();
        readItem.mockRestore();
    });

    it('leaves out a bag entry that is not a draft', () => {
        const stop = registerComposerDrafts();

        shellStore.setState({ tabState: { alpha: { payload: 42 } } });

        expect(composerEventsStore.getState().byConnection['alpha']).toBeUndefined();

        stop();
    });

    it('does not step on a composer that is already holding an event', () => {
        const stop = registerComposerDrafts();

        connectionTab('alpha');

        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'otro',
            eventResource: RESOURCE,
            payload: '',
            payloadType: 'json',
            schema: '',
        });

        shellStore.setState({ tabState: { alpha: DRAFT } });

        expect(composerEventsStore.getState().byConnection['alpha']).toMatchObject({
            eventName: 'otro',
        });

        stop();
    });

    it('hears no more once it is told to stop', () => {
        const stop = registerComposerDrafts();

        stop();

        connectionTab('alpha');

        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'saludo',
            eventResource: RESOURCE,
            payload: 'hola',
            payloadType: 'json',
            schema: '',
        });

        expect(shellStore.getState().tabState['alpha']).toBeUndefined();
    });

    describe('of an operation', () => {
        const OPERATION = {
            dirty: true,
            graphql: { query: 'subscription Tick { tick }', variables: '{}' },
            name: 'Tick',
            resource: 'mandor://local/events/item/operation/tick',
        };

        it('is laid down beside the event of the same connection', () => {
            const stop = registerComposerDrafts();

            connectionTab('alpha');

            composerEventsStore.getState().select('alpha', {
                event: '',
                eventName: 'saludo',
                eventResource: RESOURCE,
                payload: 'hola',
                payloadType: 'json',
                schema: '',
            });
            operationComposerStore.getState().restore('alpha', OPERATION);

            expect(shellStore.getState().tabState['alpha']).toMatchObject({
                eventName: 'saludo',
                operation: OPERATION,
            });

            stop();
        });

        it('is the whole draft of a connection that holds no event, and goes when let go', () => {
            const stop = registerComposerDrafts();

            operationComposerStore.getState().restore('alpha', OPERATION);

            expect(shellStore.getState().tabState['alpha']).toEqual({ operation: OPERATION });

            operationComposerStore.getState().clear('alpha');

            expect(shellStore.getState().tabState['alpha']).toBeUndefined();

            stop();
        });

        it('comes back with the app, and leaves out one that is not an operation', () => {
            const stop = registerComposerDrafts();

            shellStore.setState({
                tabState: {
                    alpha: { operation: OPERATION },
                    beta: { operation: { graphql: 42 } },
                },
            });

            expect(operationComposerStore.getState().byConnection['alpha']).toEqual(OPERATION);
            expect(operationComposerStore.getState().byConnection['beta']).toBeUndefined();

            stop();
        });

        it('does not step on a composer that is already holding an operation', () => {
            const stop = registerComposerDrafts();

            connectionTab('alpha');
            operationComposerStore.getState().select('alpha', {
                graphql: { query: '{ otra }', variables: '' },
                name: 'Otra',
                resource: OPERATION.resource,
            });

            shellStore.setState({ tabState: { alpha: { operation: OPERATION } } });

            expect(operationComposerStore.getState().byConnection['alpha']?.name).toBe('Otra');

            stop();
        });
    });
});

/** A connection that goes from one transport to the other keeps what it held on each. */
describe('the draft of a Socket.IO connection', () => {
    const SOCKETIO = { ...DRAFT, event: 'chat:hello', payload: 'por socket.io' };

    beforeEach(() => {
        socketIoComposerStore.getState().reset();
    });

    it('travels beside the flat one of the WebSocket', () => {
        const stop = registerComposerDrafts();

        connectionTab('alpha');
        composerEventsStore.getState().restore('alpha', { ...DRAFT, payloadType: 'json' });
        socketIoComposerStore.getState().restore('alpha', { ...SOCKETIO, payloadType: 'json' });

        expect(shellStore.getState().tabState['alpha']).toMatchObject({
            payload: DRAFT.payload,
            socketio: { event: 'chat:hello', payload: 'por socket.io' },
        });

        stop();
        socketIoComposerStore.getState().reset();
    });

    it('comes back to its own composer when the session lands', () => {
        const stop = registerComposerDrafts();

        shellStore.getState().setTabState({ alpha: { ...DRAFT, socketio: SOCKETIO } });

        expect(composerEventsStore.getState().byConnection['alpha']?.payload).toBe(DRAFT.payload);
        expect(socketIoComposerStore.getState().byConnection['alpha']).toMatchObject({
            event: 'chat:hello',
            payload: 'por socket.io',
        });

        stop();
        socketIoComposerStore.getState().reset();
    });
});

describe('the draft of an MQTT connection', () => {
    it('comes back with how it is to be published', () => {
        mqttComposerStore.getState().reset();
        const stop = registerComposerDrafts();
        const publish = { qos: 1 as const, retain: true };

        shellStore.getState().setTabState({ alpha: { ...DRAFT, mqtt: { ...DRAFT, publish } } });

        expect(mqttComposerStore.getState().byConnection['alpha']?.publish).toEqual(publish);

        stop();
        mqttComposerStore.getState().reset();
    });

    /** A kind left out of the bag is a message lost on the next start. */
    it('comes back for every kind of message a connection may hold', () => {
        const held = { ...DRAFT, eventResource: '', event: 'shop.Orders/Watch' };
        const stop = registerComposerDrafts();

        connectionTab('alpha');
        MESSAGE_STORES.forEach((store, at) => {
            store
                .getState()
                .restore('alpha', { ...held, payloadType: 'json', payload: String(at) });
        });

        const kept = shellStore.getState().tabState;

        stop();
        MESSAGE_STORES.forEach((store) => {
            store.getState().reset();
        });
        shellStore.getState().setTabState({});

        const again = registerComposerDrafts();

        shellStore.getState().setTabState(structuredClone(kept));

        expect(
            MESSAGE_STORES.map((store) => store.getState().byConnection['alpha']?.payload),
        ).toEqual(MESSAGE_STORES.map((_store, at) => String(at)));
        expect(grpcComposerStore.getState().byConnection['alpha']?.event).toBe(held.event);

        again();
        MESSAGE_STORES.forEach((store) => {
            store.getState().reset();
        });
    });
});

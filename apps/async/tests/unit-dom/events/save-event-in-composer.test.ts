import { success } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import {
    composerEventsStore,
    socketIoComposerStore,
} from '../../../src/renderer/events/composer-events-store.js';
import { placeEvent } from '../../../src/renderer/events/place-event.js';
import { saveEventInComposer } from '../../../src/renderer/events/save-event-in-composer.js';

const readItem = vi
    .spyOn(asyncBridge.collections, 'readItem')
    .mockResolvedValue(success({ kind: 'message', name: 'saludo', payload: 'viejo' }));
const writeItem = vi.spyOn(asyncBridge.collections, 'writeItem').mockResolvedValue(success({}));

const RESOURCE = 'mandor://local/events/item/message/saludo';

beforeEach(() => {
    composerEventsStore.getState().reset();
    socketIoComposerStore.getState().reset();
    readItem.mockClear();
    writeItem.mockClear();
});

describe('saving the event in the composer', () => {
    it('writes the payload into the file it came from and comes out clean', async () => {
        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'saludo',
            eventResource: RESOURCE,
            payload: '',
            payloadType: 'json',
            schema: '',
        });
        composerEventsStore.getState().setPayload('alpha', 'nuevo');

        expect(await saveEventInComposer('message', 'alpha')).toBeNull();

        expect(writeItem).toHaveBeenCalledWith({
            fields: { kind: 'message', name: 'saludo', payload: 'nuevo', payloadType: 'json' },
            path: 'message/saludo',
            workspaceId: 'events',
        });
        expect(composerEventsStore.getState().byConnection['alpha']?.dirty).toBe(false);
    });

    it('writes no wait for an ack that the file never said and nobody touched', async () => {
        readItem.mockResolvedValueOnce(
            success({ kind: 'socketio', name: 'saludo', payload: 'viejo' }),
        );
        placeEvent(
            'socketio',
            'alpha',
            { name: 'saludo', resource: RESOURCE },
            { kind: 'socketio', name: 'saludo', payload: 'viejo' },
        );
        socketIoComposerStore.getState().setPayload('alpha', 'nuevo');

        expect(await saveEventInComposer('socketio', 'alpha')).toBeNull();

        expect(writeItem.mock.calls[0]?.[0].fields).not.toHaveProperty('expectAck');
    });

    it('writes the declared format alongside the payload', async () => {
        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'saludo',
            eventResource: RESOURCE,
            payload: 'igual',
            payloadType: 'text',
            schema: '',
        });
        composerEventsStore.getState().setPayloadType('alpha', 'json');
        composerEventsStore.getState().setPayload('alpha', '{}');

        expect(await saveEventInComposer('message', 'alpha')).toBeNull();

        expect(writeItem).toHaveBeenCalledWith({
            fields: { kind: 'message', name: 'saludo', payload: '{}', payloadType: 'json' },
            path: 'message/saludo',
            workspaceId: 'events',
        });
    });

    it('writes how the bytes of a binary payload are written, and only of a binary one', async () => {
        composerEventsStore.getState().setPayload('alpha', '00 ff');
        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'saludo',
            eventResource: RESOURCE,
            payload: '00 ff',
            payloadType: 'binary',
            schema: '',
        });
        composerEventsStore.getState().setBinaryEncoding('alpha', 'hex');

        expect(await saveEventInComposer('message', 'alpha')).toBeNull();

        composerEventsStore.getState().setPayloadType('alpha', 'text');

        expect(await saveEventInComposer('message', 'alpha')).toBeNull();
        expect(writeItem.mock.calls[0]?.[0].fields).toMatchObject({ binaryEncoding: 'hex' });
        expect(writeItem.mock.calls[1]?.[0].fields).toHaveProperty('binaryEncoding', undefined);
    });

    it('keeps unsaved what was typed while the write was on its way', async () => {
        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'saludo',
            eventResource: RESOURCE,
            payload: '',
            payloadType: 'json',
            schema: '',
        });
        composerEventsStore.getState().setPayload('alpha', 'uno');
        writeItem.mockImplementationOnce(() => {
            composerEventsStore.getState().setPayload('alpha', 'uno y dos');

            return Promise.resolve(success({}));
        });

        expect(await saveEventInComposer('message', 'alpha')).toBeNull();
        expect(composerEventsStore.getState().byConnection['alpha']).toMatchObject({
            dirty: true,
            payload: 'uno y dos',
        });
    });

    it('does not write when the composer holds free text', async () => {
        composerEventsStore.getState().setPayload('alpha', 'hola');

        expect(await saveEventInComposer('message', 'alpha')).toBeNull();
        expect(writeItem).not.toHaveBeenCalled();
    });

    it('does not write when nothing was typed', async () => {
        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'saludo',
            eventResource: RESOURCE,
            payload: 'igual',
            payloadType: 'text',
            schema: '',
        });

        expect(await saveEventInComposer('message', 'alpha')).toBeNull();
        expect(writeItem).not.toHaveBeenCalled();
    });
});

describe('saving a Socket.IO message in the composer', () => {
    beforeEach(() => {
        socketIoComposerStore.getState().reset();
        readItem.mockResolvedValue(
            success({ kind: 'socketio', name: 'saludo', event: 'antes', payload: 'viejo' }),
        );
    });

    it.each([
        ['an event of its own', 'chat:hello', 'chat:hello'],
        ['no event once the field is emptied', '', undefined],
        ['no event when it says the name', 'saludo', undefined],
    ])('writes %s', async (_case, typed, written) => {
        socketIoComposerStore.getState().select('alpha', {
            event: 'antes',
            eventName: 'saludo',
            eventResource: RESOURCE,
            expectAck: { enabled: true, timeoutMs: 500 },
            payload: 'viejo',
            payloadType: 'json',
            schema: '',
        });
        socketIoComposerStore.getState().setEvent('alpha', typed);

        expect(await saveEventInComposer('socketio', 'alpha')).toBeNull();

        const fields = writeItem.mock.calls[0]?.[0].fields;

        expect(fields?.['event']).toBe(written);
        expect(fields?.['expectAck']).toEqual({ enabled: true, timeoutMs: 500 });
    });
});

import { beforeEach, describe, expect, it } from 'vitest';

import {
    composerEventsStore,
    mqttComposerStore,
    socketIoComposerStore,
} from '../../../src/renderer/events/composer-events-store.js';
import { markComposerSaved } from '../support/mark-composer-saved.js';

beforeEach(() => {
    composerEventsStore.getState().reset();
});

describe('the composer events store', () => {
    it('holds one event per connection, clean when it arrives', () => {
        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'Saludo',
            eventResource: 'mandor://demo/events/item/message/saludo',
            payload: 'hola',
            payloadType: 'json',
            schema: '',
        });

        expect(composerEventsStore.getState().byConnection['alpha']).toEqual({
            dirty: false,
            event: '',
            eventName: 'Saludo',
            eventResource: 'mandor://demo/events/item/message/saludo',
            payload: 'hola',
            payloadType: 'json',
            schema: '',
        });
    });

    it('marks the event dirty on typing and clean again on a save', () => {
        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'Saludo',
            eventResource: 'mandor://demo/events/item/message/saludo',
            payload: '',
            payloadType: 'json',
            schema: '',
        });

        composerEventsStore.getState().setPayload('alpha', '{"a":1}');

        expect(composerEventsStore.getState().byConnection['alpha']?.dirty).toBe(true);

        markComposerSaved(composerEventsStore, 'alpha');

        expect(composerEventsStore.getState().byConnection['alpha']?.dirty).toBe(false);
        expect(composerEventsStore.getState().byConnection['alpha']?.payload).toBe('{"a":1}');
    });

    it('marks the event dirty when the declared format changes', () => {
        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'Saludo',
            eventResource: 'mandor://demo/events/item/message/saludo',
            payload: 'hola',
            payloadType: 'text',
            schema: '',
        });

        composerEventsStore.getState().setPayloadType('alpha', 'json');

        expect(composerEventsStore.getState().byConnection['alpha']).toMatchObject({
            dirty: true,
            payloadType: 'json',
            schema: '',
        });
    });

    it('marks the event dirty when the writing of its bytes changes', () => {
        composerEventsStore.getState().setBinaryEncoding('alpha', 'hex');

        expect(composerEventsStore.getState().byConnection['alpha']).toMatchObject({
            binaryEncoding: 'hex',
            dirty: true,
        });
    });

    it('keeps free text as a draft whose format is the schema default', () => {
        composerEventsStore.getState().setPayload('alpha', 'hola');

        expect(composerEventsStore.getState().byConnection['alpha']).toMatchObject({
            dirty: true,
            eventResource: '',
            payload: 'hola',
            payloadType: 'json',
            schema: '',
        });
    });

    it('forgets the composer of a connection that closed', () => {
        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'Saludo',
            eventResource: 'mandor://demo/events/item/message/saludo',
            payload: '',
            payloadType: 'json',
            schema: '',
        });

        composerEventsStore.getState().clear('alpha');

        expect(composerEventsStore.getState().byConnection['alpha']).toBeUndefined();
    });
});

describe('the composers of the two kinds of message', () => {
    it('marks the event of its own as typing, and leaves the other composer alone', () => {
        socketIoComposerStore.getState().reset();
        socketIoComposerStore.getState().setEvent('alpha', 'chat:hello');

        expect(socketIoComposerStore.getState().byConnection['alpha']).toMatchObject({
            dirty: true,
            event: 'chat:hello',
        });
        expect(composerEventsStore.getState().byConnection['alpha']).toBeUndefined();

        socketIoComposerStore.getState().reset();
    });
});

describe('how a publication is to be delivered', () => {
    it('keeps each part said and marks the event dirty', () => {
        mqttComposerStore.getState().select('alpha', {
            event: 'casa/luz',
            eventName: 'Saludo',
            eventResource: '',
            payload: '',
            payloadType: 'text',
            schema: '',
        });

        mqttComposerStore.getState().setPublish('alpha', { qos: 1 });
        mqttComposerStore.getState().setPublish('alpha', { retain: true });

        expect(mqttComposerStore.getState().byConnection['alpha']).toMatchObject({
            dirty: true,
            publish: { qos: 1, retain: true },
        });
    });
});

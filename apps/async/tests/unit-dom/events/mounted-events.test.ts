import { beforeEach, describe, expect, it } from 'vitest';

import { composerEventsStore } from '../../../src/renderer/events/composer-events-store.js';
import { mountedEvents } from '../../../src/renderer/events/mounted-events.js';

beforeEach(() => {
    composerEventsStore.getState().reset();
});

describe('the messages the connections have mounted', () => {
    it('names the connection and the file of each, and leaves free text out', () => {
        composerEventsStore.getState().select('alpha', {
            event: '',
            eventName: 'saludo',
            eventResource: 'mandor://local/events/item/saludo',
            payload: 'hola',
            payloadType: 'text',
            schema: '',
        });
        composerEventsStore.getState().setPayload('beta', 'suelto');

        expect(mountedEvents('message')).toEqual([
            {
                connectionId: 'alpha',
                name: 'saludo',
                resource: 'mandor://local/events/item/saludo',
            },
        ]);
    });
});

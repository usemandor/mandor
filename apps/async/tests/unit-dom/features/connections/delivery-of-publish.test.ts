import { describe, expect, it } from 'vitest';

import { DELIVERY_OF } from '../../../../src/renderer/features/connections/lib/delivery-of-publish.js';

const ON = { enabled: true, key: 'persistent', value: 'true' };

describe('what main is told about a delivery (DELIVERY_OF)', () => {
    it('asks a STOMP broker for a receipt and names the type of the payload', () => {
        expect(DELIVERY_OF.stomp(undefined, 'json')).toEqual({
            delivery: { properties: { contentType: 'application/json' }, receipt: true },
        });
    });

    it('sends the headers written, and the content type the person wrote over its own', () => {
        const headers = [ON, { enabled: true, key: 'content-type', value: 'text/csv' }];

        expect(DELIVERY_OF.stomp({ headers, receipt: false }, 'text')).toEqual({
            delivery: { headers, properties: {}, receipt: false },
        });
    });

    /** STOMP tells header names apart by case: this one is another header, and both leave. */
    it('keeps its own content type beside a header only spelled like it', () => {
        const headers = [{ enabled: true, key: 'Content-Type', value: 'text/csv' }];

        expect(DELIVERY_OF.stomp({ headers }, 'text')).toEqual({
            delivery: { headers, properties: { contentType: 'text/plain' }, receipt: undefined },
        });
    });

    it('tells MQTT only what MQTT takes, and nothing where there is no broker', () => {
        expect(DELIVERY_OF.mqtt({ headers: [ON], qos: 1 }, 'text')).toEqual({
            delivery: { properties: undefined, qos: 1, retain: undefined },
        });
        expect(DELIVERY_OF.mqtt(undefined, 'text')).toEqual({});
        expect(DELIVERY_OF.websocket({ qos: 1 }, 'text')).toEqual({});
    });
});

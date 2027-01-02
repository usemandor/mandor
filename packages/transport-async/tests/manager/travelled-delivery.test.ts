import { describe, expect, it } from 'vitest';

import { travelledDelivery } from '../../src/manager/travelled-delivery.js';

const DELIVERY = { qos: 1, retain: true, properties: { contentType: 'text/plain' } } as const;

describe('what the timeline says of a delivery', () => {
    it('leaves out the properties a 3.1.1 connection keeps and does not send', () => {
        expect(
            travelledDelivery({ transport: 'mqtt', mqtt: { version: '3.1.1' } }, DELIVERY),
        ).toEqual({ qos: 1, retain: true });
    });

    it.each([
        { transport: 'mqtt', mqtt: { version: '5' } },
        { transport: 'mqtt' },
        { transport: 'stomp' },
    ] as const)('keeps them on %j', (request) => {
        expect(travelledDelivery(request, DELIVERY)).toEqual(DELIVERY);
    });

    it('has nothing to say of an emission without one', () => {
        expect(travelledDelivery({ transport: 'websocket' })).toEqual({});
    });

    it('says the user properties of MQTT 5 in the order they leave', () => {
        const userProperties: [string, string][] = [
            ['b', '1'],
            ['a', ''],
            ['b', '2'],
        ];
        const sent = travelledDelivery(
            { transport: 'mqtt', mqtt: { version: '5' } },
            { qos: 1, properties: { userProperties } },
        );

        expect(sent.properties?.userProperties).toEqual([
            ['b', '1'],
            ['b', '2'],
            ['a', ''],
        ]);
    });
});

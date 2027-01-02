import { describe, expect, it } from 'vitest';

import { FormatError, type CollectionItem } from '../../src/index.js';
import { createMqttMessageItem } from '../../src/message/create-mqtt-message-item.js';
import { mqttMessageItemBody } from '../../src/message/mqtt-message-item-body.js';
import { MQTT_MESSAGE_ITEM_KIND } from '../../src/message/mqtt-message-item-kind.js';
import { mqttMessageItemSchema } from '../../src/message/mqtt-message-item-schema.js';
import type { MqttMessageItem } from '../../src/message/mqtt-message-item.js';
import { parseMqttMessageItem } from '../../src/message/parse-mqtt-message-item.js';

const FULL: MqttMessageItem = {
    name: 'Reading',
    topic: 'sensors/kitchen/temp',
    qos: 2,
    retain: true,
    properties: {
        contentType: 'application/json',
        responseTopic: 'sensors/replies',
        correlationData: 'reading-1',
        messageExpirySeconds: 60,
        userProperties: [{ enabled: true, key: 'unit', value: 'c' }],
    },
    payload: '{"value":21}',
    payloadType: 'json',
};

function itemOf(body: Record<string, unknown>): CollectionItem {
    return { kind: MQTT_MESSAGE_ITEM_KIND, name: 'Reading', tags: [], body };
}

describe('the MQTT message', () => {
    it('is made out of nothing but a name', () => {
        expect(createMqttMessageItem({ name: 'Reading' })).toEqual({
            name: 'Reading',
            payload: '',
            payloadType: 'json',
            schema: '',
        });
    });

    it('comes back from its item as it was written', () => {
        expect(parseMqttMessageItem(itemOf(mqttMessageItemBody(FULL)))).toEqual({
            ...FULL,
            schema: '',
        });
    });

    it('writes nothing for what a publish says without being told', () => {
        const body = mqttMessageItemBody({
            name: 'Reading',
            topic: ' ',
            qos: 0,
            retain: false,
            payload: '',
            payloadType: 'text',
        });

        expect(body['topic']).toBeUndefined();
        expect(body['qos']).toBeUndefined();
        expect(body['retain']).toBeUndefined();
    });

    it.each([{ topic: '  ' }, { qos: 3 }, { properties: { messageExpirySeconds: 0 } }])(
        'refuses %j',
        (wrong) => {
            expect(mqttMessageItemSchema.safeParse({ ...FULL, ...wrong }).success).toBe(false);
            expect(() => parseMqttMessageItem(itemOf({ ...FULL, ...wrong }))).toThrow(FormatError);
        },
    );
});

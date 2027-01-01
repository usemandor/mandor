import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { mqttPublishOf } from '../../src/workspace/mqtt-publish-of-item.js';
import { operationOfItem } from '../../src/workspace/operation-of-item.js';

function item(kind: string, body: Record<string, unknown>): CollectionItem {
    return { kind, name: 'orden', tags: [], body };
}

describe('how an MQTT message is published', () => {
    it('is said by its quality of service, its retain flag and its properties', () => {
        const held = item('mqtt', {
            topic: 'a/b',
            qos: 1,
            retain: true,
            properties: { contentType: 'text/plain' },
        });

        expect(mqttPublishOf(held)).toEqual({
            qos: 1,
            retain: true,
            properties: { contentType: 'text/plain' },
        });
    });

    it('says a message nobody gave a topic', () => {
        expect(mqttPublishOf(item('mqtt', {}))).toEqual({ isTopicless: true });
    });

    it('is nothing for any other item', () => {
        expect(mqttPublishOf(item('message', { topic: 'a' }))).toBeUndefined();
    });

    it('claims those keys of an MQTT message alone', () => {
        const body = { topic: 'a', qos: 1 };
        const broker = operationOfItem(item('mqtt', body), 'a', '', undefined);
        const socket = operationOfItem(item('message', body), 'a', '', undefined);

        expect(broker.message?.extras).toEqual({});
        expect(broker.transport).toBe('mqtt');
        expect(socket.message?.extras).toEqual(body);
    });
});

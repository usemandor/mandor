import { describe, expect, it } from 'vitest';

import { MQTT_BESIDE } from '../../../src/asyncapi/document/mqtt-beside.js';
import { mqttOperationOf, withMqttMessage } from '../../../src/asyncapi/export/mqtt-bindings.js';

describe('what a document says of an MQTT publish', () => {
    it('says nothing of a publish with nothing set', () => {
        expect(mqttOperationOf(undefined)).toEqual({});
        expect(withMqttMessage({ name: 'a' }, {})).toEqual({ name: 'a' });
    });

    it('says beside the operation that nobody gave it a topic', () => {
        expect(mqttOperationOf({ isTopicless: true })).toEqual({
            [MQTT_BESIDE]: { noTopic: true },
        });
    });

    it('adds its binding to the ones a message came with', () => {
        const written = withMqttMessage(
            { bindings: { mqtt: { payloadFormatIndicator: 1 }, ws: {} } },
            { properties: { contentType: 'text/plain' } },
        );

        expect(written['bindings']).toEqual({
            ws: {},
            mqtt: {
                payloadFormatIndicator: 1,
                contentType: 'text/plain',
                bindingVersion: '0.2.0',
            },
        });
    });
});

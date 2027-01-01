import type { InteropMessage } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { mqttPublishRead, withoutMqttRead } from '../../../src/asyncapi/import/mqtt-publish.js';

function message(extras: Record<string, unknown>): InteropMessage {
    return { name: 'a', headers: undefined, examples: [], payloadSchema: undefined, extras };
}

describe('how a document says a message is published', () => {
    it('leaves out what does not read and keeps the rest', () => {
        const operation = { bindings: { mqtt: { qos: 7, retain: true } } };
        const raw = { bindings: { mqtt: { correlationData: { examples: ['x'] } } } };

        expect(mqttPublishRead(operation, raw)).toEqual({
            mqtt: { retain: true, properties: { correlationData: 'x' } },
        });
        expect(mqttPublishRead({}, {})).toEqual({});
    });

    it('takes from the message what the item now holds, and leaves what it does not', () => {
        const read = withoutMqttRead(
            message({
                bindings: { mqtt: { contentType: 'a/b', payloadFormatIndicator: 1 } },
            }),
        );

        expect(read.extras).toEqual({ bindings: { mqtt: { payloadFormatIndicator: 1 } } });
        expect(withoutMqttRead(message({ bindings: { mqtt: {} } })).extras).toEqual({});
        expect(withoutMqttRead(message({ title: 'b' })).extras).toEqual({ title: 'b' });
    });
});

import { describe, expect, it } from 'vitest';

import type { WsMessage } from '../../src/client/ws-message.js';
import { MqttTraffic } from '../../src/mqtt/mqtt-traffic.js';

describe('what travels over a connection', () => {
    it.each(['dropped', 'discard'] as const)('says nothing more once %s', (end) => {
        const heard: WsMessage[] = [];
        const traffic = new MqttTraffic(
            {
                onMessage: (message) => {
                    heard.push(message);
                },
            },
            () => undefined,
            1_000,
        );

        traffic.inbox.open();
        traffic[end]();
        traffic.arrived({ kind: 'text', data: 'late' });
        traffic.answered({ cmd: 'puback', messageId: 1 });

        expect(heard).toEqual([]);
    });
});

import { describe, expect, it } from 'vitest';

import type { WsMessage } from '../../src/client/ws-message.js';
import { MqttSessionMemory } from '../../src/mqtt/mqtt-session-memory.js';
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
            {
                open: () => undefined,
                answerTimeoutMs: 1_000,
                memory: new MqttSessionMemory(),
                fail: () => undefined,
            },
        );

        traffic.inbox.open();
        traffic[end]();
        traffic.arrived({ kind: 'text', data: 'late' });
        traffic.answered({ cmd: 'puback', messageId: 1 });

        expect(heard).toEqual([]);
    });
});

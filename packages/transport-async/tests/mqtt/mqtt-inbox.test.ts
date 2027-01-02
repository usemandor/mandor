import { describe, expect, it } from 'vitest';

import type { WsMessage } from '../../src/client/ws-message.js';
import { MqttInbox } from '../../src/mqtt/mqtt-inbox.js';

describe('what arrives before the connection is said open', () => {
    it('waits, then goes through in order, and nothing waits after', () => {
        const delivered: string[] = [];
        const inbox = new MqttInbox(({ data }: WsMessage) => {
            delivered.push(String(data));
        });

        inbox.take({ kind: 'text', data: 'a' });

        expect(delivered).toEqual([]);

        inbox.open();
        inbox.take({ kind: 'text', data: 'b' });
        inbox.open();

        expect(delivered).toEqual(['a', 'b']);
    });
});

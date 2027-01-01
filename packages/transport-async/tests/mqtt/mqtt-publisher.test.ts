import { describe, expect, it } from 'vitest';

import type { WsMessage } from '../../src/client/ws-message.js';
import { MqttPublisher } from '../../src/mqtt/mqtt-publisher.js';
import { sessionSaying } from '../support/mqtt-session.js';

describe('the publisher', () => {
    it('says a message the library did not write', () => {
        const publisher = new MqttPublisher(() => undefined);

        expect(() => {
            publisher.publish(sessionSaying(undefined, false), 'x', { event: 'a' });
        }).toThrow(expect.objectContaining({ reason: 'client-refused' }));
    });

    it('takes an answer to nothing it published for nothing', () => {
        const reported: WsMessage[] = [];
        const publisher = new MqttPublisher((message) => {
            reported.push(message);
        });

        publisher.answer({ cmd: 'puback', messageId: 9 });
        publisher.answer({ cmd: 'pubcomp' });

        expect(reported).toEqual([]);
    });
});

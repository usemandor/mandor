import { describe, expect, it } from 'vitest';

import { MqttSubscriber } from '../../src/mqtt/mqtt-subscriber.js';

describe('the subscriber', () => {
    it('asks nothing of a connection that is not open', async () => {
        const subscriber = new MqttSubscriber(() => undefined, 1_000);

        await expect(subscriber.subscribe({ destination: 'a' })).rejects.toMatchObject({
            reason: 'connection-lost',
        });
        await expect(subscriber.unsubscribe('a')).rejects.toMatchObject({
            reason: 'connection-lost',
        });
    });
});

import { describe, expect, it } from 'vitest';

import { parseConnection, type StompOptions } from '../../src/index.js';
import { stompOptionsSchema } from '../../src/connection/stomp-options.js';

const BROKER = {
    environmentId: null,
    headers: [],
    id: 'home',
    name: 'Home',
    transport: 'stomp',
    url: 'stomps://broker.test:61614',
};

const OPTIONS = {
    version: '1.1',
    host: 'shop',
    heartbeatOutMs: 0,
    heartbeatInMs: 5_000,
    maximumMessageSizeKiB: 64,
    verifyCertificate: false,
} satisfies StompOptions;

describe('stompOptionsSchema', () => {
    it('keeps every setting of a broker connection, beside its subscriptions', () => {
        const subscriptions = [{ destination: '/topic/orders', enabled: true }];
        const parsed = parseConnection({ ...BROKER, stomp: OPTIONS, subscriptions });

        expect(parsed.stomp).toEqual(OPTIONS);
        expect(parsed.subscriptions).toEqual(subscriptions);
    });

    it.each([{ version: '2.0' }, { heartbeatOutMs: -1 }, { heartbeatInMs: 3_600_001 }])(
        'refuses %j',
        (options) => {
            expect(stompOptionsSchema.safeParse(options).success).toBe(false);
        },
    );

    it.each([
        'stomp://broker.test',
        'stomps://broker.test',
        'ws://broker.test/ws',
        'wss://broker.test/ws',
    ])('dials %s', (url) => {
        expect(parseConnection({ ...BROKER, url }).url).toBe(url);
    });

    it('refuses an address no broker is dialed at', () => {
        expect(() => parseConnection({ ...BROKER, url: 'mqtt://broker.test' })).toThrow();
    });
});

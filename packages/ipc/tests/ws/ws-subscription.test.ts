import { describe, expect, it } from 'vitest';

import { wsSubscribeRequestSchema, wsUnsubscribeRequestSchema } from '../../src/index.js';
import { wsSubscriptionStateSchema } from '../../src/ws/ws-subscription.js';

const subscription = { destination: 'home/{{room}}', enabled: true, mqtt: { qos: 1 } };

describe('ws:subscribe payload', () => {
    it('accepts a connection and one of its subscriptions', () => {
        const request = { connectionId: 'broker', workspaceId: 'ws', subscription };

        expect(wsSubscribeRequestSchema.parse(request)).toEqual(request);
    });

    it.each([
        { connectionId: 'broker', workspaceId: 'ws' },
        { connectionId: 'broker', workspaceId: 'ws', subscription, extra: true },
    ])('rejects %j', (request) => {
        expect(wsSubscribeRequestSchema.safeParse(request).success).toBe(false);
    });
});

describe('ws:unsubscribe payload', () => {
    it('accepts the filter as the connection writes it', () => {
        const request = { connectionId: 'broker', workspaceId: 'ws', destination: 'a/{{b}}' };

        expect(wsUnsubscribeRequestSchema.parse(request)).toEqual(request);
    });

    it('rejects a request that names no filter', () => {
        const request = { connectionId: 'broker', workspaceId: 'ws', destination: '' };

        expect(wsUnsubscribeRequestSchema.safeParse(request).success).toBe(false);
    });
});

describe('the state of a subscription', () => {
    it('names the filter as written and as the broker was asked', () => {
        const state = { destination: 'a/{{b}}', filter: 'a/1', outcome: 'subscribed', qos: 1 };

        expect(wsSubscriptionStateSchema.parse(state)).toEqual(state);
    });
});

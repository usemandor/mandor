import { describe, expect, it } from 'vitest';

import {
    wsAcknowledgementSchema,
    wsAcknowledgeRequestSchema,
} from '../../src/ws/ws-acknowledge.js';
import { wsSubscriptionStateSchema } from '../../src/ws/ws-subscription.js';

describe('what comes back of an answer', () => {
    it('says whether the broker confirmed it', () => {
        expect(wsAcknowledgementSchema.parse({ confirmed: false })).toEqual({ confirmed: false });
        expect(wsAcknowledgementSchema.safeParse({}).success).toBe(false);
    });

    it('keeps the id of a subscription on its state', () => {
        const state = { destination: '/queue/a', filter: '/queue/a', outcome: 'subscribed', id: 3 };

        expect(wsSubscriptionStateSchema.parse(state)).toEqual(state);
    });
});

describe('ws:acknowledge payload', () => {
    it.each([
        { connectionId: 'broker', messageId: 'm-1' },
        { connectionId: 'broker', messageId: 'm-1', subscription: 2, refuse: true },
    ])('accepts %j', (request) => {
        expect(wsAcknowledgeRequestSchema.parse(request)).toEqual(request);
    });

    it.each([
        { connectionId: 'broker' },
        { connectionId: 'broker', messageId: '' },
        { connectionId: 'broker', messageId: 'm', subscription: -1 },
        { connectionId: 'broker', messageId: 'm', extra: true },
    ])('rejects %j', (request) => {
        expect(wsAcknowledgeRequestSchema.safeParse(request).success).toBe(false);
    });
});

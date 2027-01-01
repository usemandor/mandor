import { describe, expect, it } from 'vitest';

import { wsAcknowledgeRequestSchema } from '../../src/ws/ws-acknowledge.js';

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

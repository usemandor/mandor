import { describe, expect, it } from 'vitest';

import { createCallTurns } from '../../../../src/main/ws/call-turns.js';

describe('the order of what is asked of a call (createCallTurns)', () => {
    it('hands a message to its call only once the start before it has settled', async () => {
        const turns = createCallTurns();
        const order: string[] = [];
        const start = Promise.withResolvers<undefined>();
        const started = turns.next('a', async () => {
            await start.promise;
            order.push('start');
        });
        const sent = turns.next('a', () => {
            order.push('message');

            return Promise.resolve();
        });

        start.resolve(undefined);
        await Promise.all([started, sent]);

        expect(order).toEqual(['start', 'message']);
    });

    it('starts with no call waiting to be handed to the port', () => {
        expect(createCallTurns().starting.size).toBe(0);
    });
});

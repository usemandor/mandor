import { describe, expect, it, vi } from 'vitest';

import { graphqlPinger } from '../../src/graphql/graphql-pinger.js';

describe('the line of a GraphQL socket as its watchdog sees it', () => {
    it('writes its ping, and tells the watchdog of a pong for as long as it listens', () => {
        const ping = vi.fn();
        const answered = vi.fn();
        const line = graphqlPinger(ping, () => 7);

        line.ping();
        line.on('pong', answered);
        line.pong();
        line.off('pong', answered);
        line.pong();

        expect(ping).toHaveBeenCalledOnce();
        expect(answered).toHaveBeenCalledOnce();
        expect(line.received()).toBe(7);
    });
});

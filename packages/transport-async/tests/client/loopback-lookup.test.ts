import dns from 'node:dns';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { loopbackLookup } from '../../src/client/loopback-lookup.js';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('the lookup of a direct socket', () => {
    it('answers both loopbacks for a name under localhost without asking the system', () => {
        const asked = vi.spyOn(dns, 'lookup');
        const done = vi.fn();

        loopbackLookup('api.localhost', { all: true }, done);

        expect(done).toHaveBeenCalledWith(null, [
            { address: '::1', family: 6 },
            { address: '127.0.0.1', family: 4 },
        ]);
        expect(asked).not.toHaveBeenCalled();
    });

    it('answers one address when one is asked', () => {
        const done = vi.fn();

        loopbackLookup('localhost.', {}, done);

        expect(done).toHaveBeenCalledWith(null, '127.0.0.1', 4);
    });

    it('asks the system for any other name', () => {
        const asked = vi.spyOn(dns, 'lookup').mockImplementation(() => undefined);

        loopbackLookup('localhost.example.com', { all: true }, vi.fn());

        expect(asked).toHaveBeenCalledOnce();
    });
});

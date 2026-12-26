import dns from 'node:dns';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { resolveName } from '../../src/timing/resolve-name.js';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('the names of this machine', () => {
    it.each(['localhost', 'api.localhost', 'a.b.LOCALHOST', 'localhost.'])(
        'answers both loopbacks for %s without asking the system',
        (name) => {
            const asked = vi.spyOn(dns, 'lookup');
            const done = vi.fn();

            resolveName(name, done);

            expect(done).toHaveBeenCalledWith(null, [
                { address: '::1', family: 6 },
                { address: '127.0.0.1', family: 4 },
            ]);
            expect(asked).not.toHaveBeenCalled();
        },
    );

    it.each(['notlocalhost', 'localhost.example.com'])('asks the system for %s', (name) => {
        const asked = vi.spyOn(dns, 'lookup').mockImplementation(() => undefined);

        resolveName(name, vi.fn());

        expect(asked).toHaveBeenCalledOnce();
    });
});

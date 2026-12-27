import { describe, expect, it } from 'vitest';

import { namesDestination } from '../../src/environment/named-destination.js';

const SOURCES = [{ baseUrl: 'https://api.example.com/v1' }, { host: 'staging.example.com' }];
const scope = { naming: SOURCES, chain: [] };

describe('the host a secret of the call may go to', () => {
    it('asks nothing of a call that brought none', () => {
        expect(namesDestination({ chain: [] }, '{{u}}', 'https://anywhere.test/')).toBe(true);
    });

    it('takes an address a source holds, whatever its path', () => {
        const url = 'https://api.example.com/orders';

        expect(namesDestination(scope, url, url)).toBe(true);
    });

    it('takes a host the url only reaches with the values of a source', () => {
        const final = 'https://staging.example.com/orders';

        expect(namesDestination(scope, 'https://{{host}}/orders', final)).toBe(true);
    });

    it('refuses a url written whole that no source holds', () => {
        const url = 'https://other.test/orders';

        expect(namesDestination(scope, url, url)).toBe(false);
    });

    it('refuses a host the call chose for a variable of the url', () => {
        const final = 'https://other.test/orders';

        expect(namesDestination(scope, 'https://{{host}}/orders', final)).toBe(false);
    });
});

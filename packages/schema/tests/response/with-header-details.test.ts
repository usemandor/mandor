import { describe, expect, it } from 'vitest';

import { withHeaderDetails } from '../../src/response/with-header-details.js';

const HELD = [{ name: 'Location', value: '/old', description: 'Where it is.', schema: '{}' }];

describe('the headers of an answer taken as the ones expected', () => {
    it('keep what was said of the one of their name, with the value that came', () => {
        expect(withHeaderDetails([{ name: 'location', value: '/new' }], HELD)).toEqual([
            { name: 'location', value: '/new', description: 'Where it is.', schema: '{}' },
        ]);
    });

    it('say nothing of a header nothing was said of', () => {
        const came = [{ name: 'X-Trace', value: '1' }];

        expect(withHeaderDetails(came, HELD)).toEqual(came);
        expect(withHeaderDetails(came)).toEqual(came);
    });
});

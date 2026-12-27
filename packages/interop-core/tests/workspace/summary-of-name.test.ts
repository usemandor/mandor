import { describe, expect, it } from 'vitest';

import { summaryOfName } from '../../src/workspace/summary-of-name.js';

describe('the summary a name gives its operation', () => {
    it('is the name when it says more than the route', () => {
        expect(summaryOfName('List roles', 'GET', '/roles')).toBe('List roles');
        expect(summaryOfName('POST /roles', 'GET', '/roles')).toBe('POST /roles');
    });

    it.each(['/roles', 'GET /roles', 'get /Roles'])('is none for the name "%s"', (name) => {
        expect(summaryOfName(name, 'GET', '/roles')).toBeUndefined();
    });
});

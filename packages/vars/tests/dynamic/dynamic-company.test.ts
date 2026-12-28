import { describe, expect, it } from 'vitest';

import { drawCompany } from '../../src/dynamic/dynamic-company.js';

describe('a made-up company', () => {
    it('writes its domain and its URL from its name, under a reserved domain', () => {
        const { name, domain, url } = drawCompany();
        const host = name.toLowerCase().replace(' ', '-');

        expect(domain).toMatch(new RegExp(`^${host}\\.example\\.(com|org|net)$`, 'u'));
        expect(url.startsWith(`https://${domain}/`)).toBe(true);
    });
});

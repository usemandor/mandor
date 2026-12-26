import { describe, expect, it } from 'vitest';

import { interopServerSchema } from '../../src/ir/interop-server-schema.js';

const SERVER = {
    name: 'Production',
    url: 'https://{host}',
    protocol: 'https',
    security: [],
    variables: { host: { default: 'shop.test' } },
    extras: {},
};

describe('a server of a document', () => {
    it('is read with the variables of its url', () => {
        expect(interopServerSchema.parse(SERVER)).toEqual(SERVER);
    });

    it.each([{ url: ' ' }, { name: '' }, { port: 80 }])('is refused with %o', (wrong) => {
        expect(interopServerSchema.safeParse({ ...SERVER, ...wrong }).success).toBe(false);
    });
});

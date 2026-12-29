import { describe, expect, it } from 'vitest';

import { namedSecretsOf } from '../../src/request/named-secrets.js';

const scope = {
    secrets: { token: 'of-the-environment' },
    secretNames: ['token', 'shared', 'pin'],
    globals: { values: {}, secrets: { token: 'of-the-globals', shared: 'global-value' } },
};

describe('the secrets a send resolves with', () => {
    it('are the kept ones by name, the environment over the globals', () => {
        expect(namedSecretsOf({ scope: scope, script: {} })).toEqual([
            ['token', 'of-the-environment'],
            ['shared', 'global-value'],
        ]);
    });

    it('include what a script or the caller set under a name marked secret', () => {
        const handed = { ...scope, handed: { pin: '1234', page: '2' } };

        expect(namedSecretsOf({ scope: handed, script: { shared: 'fresh' } })).toEqual([
            ['token', 'of-the-environment'],
            ['shared', 'global-value'],
            ['pin', '1234'],
            ['shared', 'fresh'],
        ]);
    });
});

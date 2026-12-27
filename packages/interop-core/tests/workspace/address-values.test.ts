import { describe, expect, it } from 'vitest';

import { addressRows, addressValuesOf } from '../../src/workspace/address-values.js';

function variable(name: string, value: string) {
    return { name, value, enabled: true, secret: false };
}

function values() {
    return addressValuesOf({
        environments: [
            {
                id: 'local',
                name: 'Local',
                variables: [variable('authUrl', 'http://localhost:3000')],
            },
        ],
        environmentId: 'local',
        globals: [],
        folders: [],
        collection: [
            variable('baseUrl', '{{authUrl}}'),
            variable('one', '{{other}}'),
            variable('other', '{{one}}'),
        ],
    });
}

describe('the values of an address', () => {
    it('follows a name that only names another, as a send does', () => {
        const { valueOf, aliasOf, saidByEnvironment } = values();

        expect(valueOf('baseUrl')).toBe('http://localhost:3000');
        expect(aliasOf('{{baseUrl}}')).toBe('http://localhost:3000');
        expect(saidByEnvironment('{{baseUrl}}')).toBe(true);
    });

    it('ends on names that name each other, and writes none of them', () => {
        const { valueOf, aliasOf, saidByEnvironment } = values();

        expect(valueOf('one')).toBeUndefined();
        expect(aliasOf('{{one}}')).toBe('{{one}}');
        expect(saidByEnvironment('{{one}}')).toBe(false);
        expect(addressRows('{{one}}', values())).toEqual([variable('one', '')]);
    });
});

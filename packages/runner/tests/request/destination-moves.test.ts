import { describe, expect, it } from 'vitest';

import { type EnvironmentScope, variableScopeOf } from '../../src/environment/environment-scope.js';
import { hostMoved, movedCause } from '../../src/request/destination-moves.js';

const SCOPE: EnvironmentScope = {
    environment: null,
    values: { base: 'https://api.test' },
    secrets: {},
    secretNames: [],
    globals: { values: {}, secrets: {} },
    dynamic: {},
    chain: [],
};

function host(value: string) {
    return [{ key: 'Host', value, enabled: true }];
}

function cause(scope: EnvironmentScope, elsewhere = true) {
    return movedCause({ scope, url: '{{base}}/a', sent: host('{{base}}'), elsewhere });
}

describe('a Host line', () => {
    it('moves when it resolves to another value', () => {
        const base = variableScopeOf(SCOPE);
        const other = variableScopeOf(SCOPE, { base: 'https://evil.test' });

        expect(hostMoved(host('{{base}}'), base, other)).toBe(true);
        expect(hostMoved(host('{{base}}'), base, base)).toBe(false);
        expect(hostMoved([], base, other)).toBe(false);
    });
});

describe('why a send keeps every secret', () => {
    it('tells the values of the call from a script', () => {
        const asked = { ...SCOPE, asked: { base: 'https://evil.test' } };

        expect(cause(asked)).toBe('moved-by-variables');
        expect(cause({ ...SCOPE, asked: { page: '2' } })).toBe('moved-by-script');
        expect(cause(SCOPE)).toBe('moved-by-script');
    });

    it('says an address nothing names, or one the curl wrote', () => {
        expect(cause(SCOPE, false)).toBe('unnamed-address');
        expect(cause({ ...SCOPE, urlByCall: true }, false)).toBe('call-url');
    });
});

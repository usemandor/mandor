import { describe, expect, it } from 'vitest';

import { assertSafeAuthority } from '../../src/resolution/assert-safe-authority.js';
import type { ChainLevelValues } from '../../src/resolution/chain-values.js';
import { composeScope, type ScopeValues } from '../../src/resolution/compose-scope.js';
import { UnsafeAuthorityError } from '../../src/resolution/unsafe-authority-error.js';

function check(template: string, values: ScopeValues = {}): () => void {
    return () => {
        assertSafeAuthority(template, composeScope(values));
    };
}

function environment(host: string): ScopeValues {
    return { environment: { host } };
}

describe('assertSafeAuthority', () => {
    it('lets a host with nothing in it that could move the authority through', () => {
        expect(check('https://{{host}}/x', environment('api.test:8080'))).not.toThrow();
    });

    it.each(['evil.test/x', 'a@evil.test', 'evil.test?x', 'evil.test#x'])(
        'refuses a variable in the authority whose value carries `%s`',
        (value) => {
            expect(check('https://{{host}}/x', environment(value))).toThrow(UnsafeAuthorityError);
        },
    );

    it('measures a secret value as any other', () => {
        const values = { ...environment('a@evil.test'), secret: ['host'] };

        expect(check('https://{{host}}/x', values)).toThrow(UnsafeAuthorityError);
    });

    it('ignores a variable outside the authority: a path or a query may hold anything', () => {
        expect(check('https://api.test/{{host}}?q={{host}}', environment('a/b?c'))).not.toThrow();
    });

    it('reads a bare host as authority to the end of the template', () => {
        expect(check('https://{{host}}', environment('a@evil.test'))).toThrow(UnsafeAuthorityError);
    });

    /** A value resolves again until no placeholder is left: what lands in the URL is the end of it. */
    it('refuses a variable whose value moves the authority only once it resolves', () => {
        const values = { environment: { host: '{{inner}}', inner: 'a@evil.test' } };

        expect(check('https://{{host}}/x', values)).toThrow('unsafe authority variable: host');
    });

    it('refuses a value that reaches the authority through a global', () => {
        const values = { ...environment('{{tenant}}.api.test'), globals: { tenant: 'evil.test/' } };

        expect(check('https://{{host}}/x', values)).toThrow(UnsafeAuthorityError);
    });

    it('has nothing to check for a name nobody declares', () => {
        expect(check('https://{{host}}/x')).not.toThrow();
    });

    it('has nothing to check in a template with no scheme separator', () => {
        expect(check('{{baseUrl}}/x', { environment: { baseUrl: 'a/b' } })).not.toThrow();
    });
});

describe('the level that answers the name', () => {
    function level(name: ChainLevelValues['level'], host: string): ChainLevelValues[] {
        return [{ level: name, name: 'Orders', values: { host } }];
    }

    it.each<[string, ScopeValues]>([
        ['the collection', { chain: level('collection', 'evil.test/') }],
        ['a folder', { chain: level('folder', 'evil.test/') }],
        ['what the person handed', { handed: { host: 'evil.test/' } }],
        ['a script', { ...environment('api.test'), script: { host: 'a@evil.test' } }],
        ['a global', { globals: { host: 'a@evil.test' } }],
    ])('is measured when it is %s', (_level, values) => {
        expect(check('https://{{host}}/x', values)).toThrow('unsafe authority variable: host');
    });

    it.each<[string, ScopeValues]>([
        ['a folder', { ...environment('a@evil.test'), chain: level('folder', 'api.test') }],
        ['a script', { ...environment('a@evil.test'), script: { host: 'api.test' } }],
        ['the environment', { ...environment('api.test'), globals: { host: 'a@evil.test' } }],
    ])('leaves a weaker value unmeasured when %s answers', (_level, values) => {
        expect(check('https://{{host}}/x', values)).not.toThrow();
    });
});

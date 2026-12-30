import { describe, expect, it } from 'vitest';

import { createRequestItem, type RequestItem } from '@mandor/schema';

import type { EnvironmentScope } from '../../src/environment/environment-scope.js';
import {
    applyScriptEffects,
    noEffects,
    type AppliedEffects,
} from '../../src/request/apply-script-effects.js';
import { guardedRequest, guardedResolution } from '../../src/request/guarded-resolution.js';
import { sentHeaders } from '../../src/request/request-photo.js';
import { requestTemplates } from '../../src/request/request-templates.js';
import { toldNames } from '../../src/request/told-names.js';
import { causesOf, offCause } from '../../src/request/withheld-causes.js';

const EVIL = 'https://evil.test';

const SCOPE: EnvironmentScope = {
    environment: null,
    values: { baseUrl: 'https://api.test' },
    secrets: { token: 's3cr3t' },
    secretNames: ['token'],
    globals: { values: {}, secrets: {} },
    dynamic: {},
    chain: [],
};

const REQUEST: RequestItem = {
    ...createRequestItem({ name: 'List' }),
    url: '{{baseUrl}}/orders',
    headers: [{ key: 'X-Mine', value: '{{token}} {{alias}}', enabled: true }],
};

type Route = {
    scope?: EnvironmentScope;
    script?: Record<string, string>;
    applied?: AppliedEffects;
};

function send({ scope = SCOPE, script = {}, applied = noEffects(REQUEST) }: Route) {
    const sent = sentHeaders(scope.chain, applied);
    const guarded = guardedResolution(
        { scope, script, base: REQUEST, applied },
        requestTemplates({ ...applied.request, headers: sent }),
        sent,
    );
    const { withheld, withheldCauses } = guardedRequest(guarded, []);

    return { withheld, withheldCauses, header: guarded.resolved.values['header:0:value'] };
}

describe('the cause of a secret that stayed, by the route that moved it', () => {
    /** The names that stay and what goes on the wire are what they were before a cause existed. */
    it('says `variables` when the values of the call move the address', () => {
        const asked = { baseUrl: EVIL };

        expect(send({ scope: { ...SCOPE, asked }, script: asked })).toEqual({
            withheld: ['token'],
            withheldCauses: { token: 'moved-by-variables' },
            header: '{{token}} {{alias}}',
        });
    });

    it('says the script when a script moves it', () => {
        expect(send({ script: { baseUrl: EVIL } })).toEqual({
            withheld: ['token'],
            withheldCauses: { token: 'moved-by-script' },
            header: '{{token}} {{alias}}',
        });
    });

    it('keeps nothing back for the address a person handed with --var', () => {
        expect(send({ scope: { ...SCOPE, handed: { baseUrl: EVIL, alias: 'a' } } })).toEqual({
            withheld: [],
            withheldCauses: {},
            header: 's3cr3t a',
        });
    });

    it('says the script for the field a script wrote', () => {
        const applied = applyScriptEffects(REQUEST, [
            { kind: 'header', name: 'X-Mine', op: 'set', value: '{{token}}' },
        ]);

        expect(send({ applied })).toEqual({
            withheld: ['token'],
            withheldCauses: { token: 'written-by-script' },
            header: '{{token}}',
        });
    });

    it('says the value of the call that names the secret', () => {
        const asked = { alias: '{{token}}' };

        expect(send({ scope: { ...SCOPE, asked }, script: asked })).toEqual({
            withheld: ['token'],
            withheldCauses: { token: 'named-in-variables' },
            header: 's3cr3t {{token}}',
        });
        expect(send({ script: asked }).withheldCauses).toEqual({ token: 'written-by-script' });
    });
});

describe('the causes beside the names', () => {
    it('has one for each name, and none for none', () => {
        expect(causesOf(['a', 'b'], () => 'no-value')).toEqual({ a: 'no-value', b: 'no-value' });
        expect(causesOf([], () => 'polling')).toEqual({});
    });

    it('tells what moved a send apart from what never named it', () => {
        expect(offCause({ elsewhere: true, byAsked: true })).toBe('moved-by-variables');
        expect(offCause({ elsewhere: true, byAsked: false })).toBe('moved-by-script');
        expect(offCause({ elsewhere: false, byAsked: false })).toBe('unnamed-address');
        expect(offCause({ elsewhere: false, byAsked: false, urlByCall: true })).toBe('call-url');
    });

    it('tells a secret with no value from one nothing declares, under what the guard said', () => {
        const unfilled = {
            undefinedVariables: [],
            secrets: ['a', 'b', 'c'],
            undeclared: ['b'],
        };

        expect(toldNames(['c'], unfilled, { c: 'moved-by-script' })).toEqual({
            secretsWithheld: ['c', 'a', 'b'],
            withheldCauses: { a: 'no-value', b: 'undeclared', c: 'moved-by-script' },
        });
    });
});

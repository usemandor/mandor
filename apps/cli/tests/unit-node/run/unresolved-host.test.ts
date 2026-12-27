// `unresolved-host.ts`: which variables a host still holds, and what the person is told of them,
// as `unresolved-host-error.ts` says it.
import { describe, expect, it } from 'vitest';

import { hostVariables, unresolvedHostMessage } from '../../../src/run/unresolved-host.js';

describe('the variables the host of a url still holds', () => {
    it.each([
        ['http://{{authUrl}}/token', ['authUrl']],
        ['http://{{a}}.{{b}}:80/x', ['a', 'b']],
        ['ws://api.{{domain}}', ['domain']],
        ['http://{{a}}.{{a}}?q=1', ['a']],
        ['http://host/{{path}}?q={{query}}#{{hash}}', []],
        ['http://{{user}}:{{pass}}@host/x', []],
        ['{{path}}', []],
    ])('of %s are %j', (url, names) => {
        expect(hostVariables(url)).toEqual(names);
    });
});

describe('what is told of them', () => {
    const many = {
        chosen: null,
        available: ['Dev', 'Prod'],
        choose: 'pass "environment"',
        hand: 'pass it in "variables"',
    };

    it('names them and the environments there are to choose', () => {
        expect(unresolvedHostMessage(['a', 'b'], many)).toBe(
            'Nothing was sent: {{a}}, {{b}} in the host of the url have no value. No environment is chosen: pass "environment" with one of: "Dev", "Prod".',
        );
    });

    it('does not pick the only environment there is when it is not the default', () => {
        expect(unresolvedHostMessage(['a'], { ...many, available: ['Dev'] })).toBe(
            'Nothing was sent: {{a}} in the host of the url has no value. No environment is chosen: the workspace has one, "Dev", and no default, so it is not picked for you: pass "environment" with it.',
        );
    });

    it('says where to set them when an environment was chosen', () => {
        expect(unresolvedHostMessage(['a'], { ...many, chosen: 'Dev' })).toBe(
            'Nothing was sent: {{a}} in the host of the url has no value. The environment "Dev" gives none: set it there (a secret is read from MANDOR_VAR_<NAME>), or pass it in "variables".',
        );
    });

    it('says so when there is no environment to choose', () => {
        expect(unresolvedHostMessage(['a'], { ...many, available: [] })).toBe(
            'Nothing was sent: {{a}} in the host of the url has no value. The workspace has no environments: create one that gives it, or pass it in "variables".',
        );
    });
});

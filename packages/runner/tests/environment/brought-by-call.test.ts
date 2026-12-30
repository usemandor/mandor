import { describe, expect, it } from 'vitest';

import { createEnvironment } from '@mandor/schema';

import { broughtBy, declaredNamesOf, namingOf } from '../../src/environment/brought-by-call.js';

function variable(name: string, enabled = true) {
    return { name, value: '', enabled, secret: true };
}

describe('what a call brought of its own', () => {
    it('keeps its values and whether it wrote the url, and nothing for a person', () => {
        expect(broughtBy({ asked: { a: '1' }, urlByCall: true })).toEqual({
            asked: { a: '1' },
            urlByCall: true,
        });
        expect(broughtBy({})).toEqual({});
    });

    it('declares what the environment and the globals switch on, and no more', () => {
        const environment = createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [variable('token'), variable('off', false)],
        });

        expect(declaredNamesOf(environment, [variable('key')])).toEqual(['token', 'key']);
        expect(declaredNamesOf(null, [])).toEqual([]);
    });

    it('names a host only for a call that brought a secret or wrote the url', () => {
        const sources = [{ baseUrl: 'https://api.test' }];

        expect(namingOf({}, ['token'], sources)).toEqual({});
        expect(namingOf({ asked: { page: '2' } }, ['token'], sources)).toEqual({});
        expect(namingOf({ asked: { token: 'x'.repeat(12) } }, ['token'], sources)).toEqual({
            naming: [...sources, {}],
        });
        expect(namingOf({ urlByCall: true }, [], sources)).toEqual({
            naming: [...sources, {}],
        });
    });
});

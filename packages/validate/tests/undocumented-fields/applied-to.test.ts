import { describe, expect, it } from 'vitest';

import { appliedTo } from '../../src/undocumented-fields/applied-to.js';

const SCHEMA = {
    allOf: [{ title: 'always' }],
    dependencies: { a: ['b'] },
    dependentSchemas: { a: { title: 'beside a' } },
};

describe('the schemas a schema applies to a value beside itself', () => {
    it.each([
        ['an object that holds the key', { a: 1 }, ['always', 'beside a']],
        ['an object without it', { b: 1 }, ['always']],
        ['a value that is no object', 'a', ['always']],
    ])('reads them for %s', (_, value, titles) => {
        expect(appliedTo(value, () => true)(SCHEMA).map((schema) => schema['title'])).toEqual(
            titles,
        );
    });
});

describe('the variants of a schema applied to a value', () => {
    const schema = { anyOf: [{ title: 'one' }, { title: 'other' }] };

    it.each([
        ['the ones it meets', 'other', ['other']],
        ['every one when it meets none', 'neither', ['one', 'other']],
    ])('are %s', (_, met, titles) => {
        const beside = appliedTo(1, (variant) => variant['title'] === met);

        expect(beside(schema).map((each) => each['title'])).toEqual(titles);
    });
});

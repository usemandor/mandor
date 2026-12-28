import { describe, expect, it } from 'vitest';

import { judgedField } from '../../src/compile-schema/judged-field.js';

describe('the field of a value that a place of a schema judges', () => {
    it.each([
        { at: [], field: '' },
        { at: ['properties', 'user', 'properties', 'a/b~c'], field: '/user/a~1b~0c' },
        { at: ['properties', 'properties'], field: '/properties' },
        { at: ['items'], field: '/*' },
        { at: ['items', 1], field: '/1' },
        { at: ['prefixItems', 0, 'contains'], field: '/0/*' },
        { at: ['additionalProperties', 'unevaluatedItems'], field: '/*/*' },
        { at: ['anyOf', 1, 'properties', 'name'], field: '/name' },
        { at: ['if', 'then', 'else', 'not'], field: '' },
        { at: ['dependentSchemas', 'card', 'properties', 'cvv'], field: '/cvv' },
        { at: ['patternProperties', '^x-'], field: '/*' },
        { at: ['propertyNames'], field: '/*' },
        { at: ['$defs', 'Email'], field: '$defs/Email' },
        { at: ['definitions', 'User', 'properties', 'id'], field: 'definitions/User/id' },
    ])('is $field for $at', ({ at, field }) => {
        expect(judgedField(at)).toBe(field);
    });
});

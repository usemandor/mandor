import { describe, expect, it } from 'vitest';

import { variablesIn } from '../../src/resource/variables-in.js';

const BASE = { name: 'base', value: 'https://a.test', enabled: true, secret: false };

describe('variablesIn', () => {
    it('reads the variables an environment carries', () => {
        expect(variablesIn({ name: 'Prod', variables: [BASE] })).toEqual([BASE]);
    });

    it.each([
        ['there are none', {}],
        ['they are not a list', { variables: 'base' }],
        ['one of them is no variable', { variables: [BASE, { value: 'x' }] }],
    ])('reads none when %s', (_why, fields) => {
        expect(variablesIn(fields)).toEqual([]);
    });
});

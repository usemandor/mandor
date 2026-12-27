import { describe, expect, it } from 'vitest';

import { formSchemaOf, formValueOf } from '../../src/workspace/form-body.js';

function row(key: string, value: string, extra: Record<string, unknown> = {}) {
    return { key, value, enabled: true, ...extra };
}

describe('the fields of a form', () => {
    it('send the rows that are on and have a name, a repeated one as a list', () => {
        const fields = [
            row('a', '1'),
            row('', 'x'),
            row('a', '2'),
            row('b', '', { enabled: false }),
        ];

        expect(JSON.parse(formValueOf(fields))).toEqual({ a: ['1', '2'] });
    });

    it('say nothing of a form with no named row', () => {
        expect(formSchemaOf([row('', 'x')])).toBeUndefined();
    });

    it('take what a row promises, and an open schema when that is not an object', () => {
        const schema = formSchemaOf([
            row('on', 'x', { schema: 'true' }),
            row('age', '1', { meta: { type: 'integer', required: true } }),
        ]);

        expect(JSON.parse(schema ?? '')).toEqual({
            type: 'object',
            properties: { on: {}, age: { type: 'integer' } },
            required: ['age'],
        });
    });
});

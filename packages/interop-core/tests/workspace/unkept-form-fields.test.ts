import { describe, expect, it } from 'vitest';

import { detailLossesOf } from '../../src/workspace/unkept-details.js';

const ONLY_MARKS = { key: 'a', value: '1', enabled: true };

// The note of a form field, told by the schema that travels in its place (unkept-form-fields.ts).
describe('what a form says of its fields', () => {
    it('tells a form field its schema cannot say: a value switched off, or words beside one', () => {
        const noteOf = (field: Record<string, unknown>, bodySchema?: string) =>
            detailLossesOf(
                { bodySchema, body: { type: 'form', fields: [{ ...ONLY_MARKS, ...field }] } },
                { formFieldUnsaid: 'formFieldDetailsDropped' },
            );
        const told = ['formFieldDetailsDropped'];

        expect(noteOf({ enabled: false })).toEqual(told);
        expect(noteOf({ enabled: false, value: '' })).toEqual([]);
        expect(noteOf({ kind: 'file', value: 'adjuntos/a.png' })).toEqual(told);
        expect(noteOf({ kind: 'file', value: '' })).toEqual([]);
        expect(noteOf({ description: 'Qué', required: true })).toEqual([]);
        expect(noteOf({ description: 'Qué' }, '{}')).toEqual(told);
        expect(noteOf({ meta: { type: 'string' } }, '{}')).toEqual(told);
        expect(noteOf({ schema: '{"maxLength":3}' }, '{}')).toEqual(told);
        expect(noteOf({ required: true }, '{}')).toEqual(told);
        expect(noteOf({ required: false }, '{}')).toEqual([]);
        expect(noteOf({ enabled: false, value: '' }, '{}')).toEqual(told);
        expect(noteOf({}, '{}')).toEqual([]);
    });

    it('tells nothing of a form field whose schema already says all of it', () => {
        const said = {
            type: 'object',
            required: ['v'],
            properties: {
                v: { type: 'string', description: 'Un dato' },
                l: { type: 'array', items: { type: 'integer' } },
                f: { type: 'string', format: 'binary' },
            },
        };
        const fields = [
            {
                ...ONLY_MARKS,
                key: 'v',
                description: 'Un dato',
                meta: { type: 'string', required: true },
            },
            { ...ONLY_MARKS, key: 'l', meta: { type: 'integer' } },
            { ...ONLY_MARKS, key: 'f', kind: 'file', value: '', enabled: true },
        ];
        const noteOf = (bodySchema: unknown, models?: Map<string, string>) =>
            detailLossesOf(
                { bodySchema: JSON.stringify(bodySchema), body: { type: 'form', fields } },
                { formFieldUnsaid: 'formFieldDetailsDropped' },
                models,
            );
        const model = new Map([
            ['Alta', '{"$ref":"Datos"}'],
            ['Datos', JSON.stringify(said)],
        ]);

        expect(noteOf(said)).toEqual([]);
        expect(noteOf({ $ref: 'Alta' }, model)).toEqual([]);
        expect(noteOf({ $ref: 'Alta' }, new Map([['Alta', '{"$ref":"Alta"}']]))).toEqual([
            'formFieldDetailsDropped',
        ]);
    });
});

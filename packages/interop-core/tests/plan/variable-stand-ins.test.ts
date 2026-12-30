import { describe, expect, it } from 'vitest';

import { rowsKeepingVariables, textKeepingVariables } from '../../src/plan/variable-stand-ins.js';

const ID = { type: 'string', examples: ['abcd1234'] };
const BOOK = { type: 'object', properties: { id: ID, tags: { type: 'array', items: ID } } };

function row(value: string, key = 'owner') {
    return { key, value, enabled: true };
}

describe('a row the document only stands in for', () => {
    it.each(['', 'abcd1234'])('keeps the variable over %j', (brought) => {
        expect(rowsKeepingVariables([row('{{id}}')], [row(brought)], () => ID)).toEqual([
            row('{{id}}'),
        ]);
    });

    it('keeps it over the default and the first of the choices of its schema', () => {
        const schema = { type: 'string', default: 'first', enum: ['one', 'two'] };

        expect(rowsKeepingVariables([row('{{id}}')], [row('first')], () => schema)).toEqual([
            row('{{id}}'),
        ]);
        expect(rowsKeepingVariables([row('{{id}}')], [row('one')], () => schema)).toEqual([
            row('{{id}}'),
        ]);
    });

    it('takes a value of the document and whether it sends the row', () => {
        const off = { ...row('own'), enabled: false };

        expect(rowsKeepingVariables([row('{{id}}')], [off], () => ID)).toEqual([off]);
        expect(rowsKeepingVariables([row('{{id}}')], [{ ...off, value: '' }], () => ID)).toEqual([
            { ...off, value: '{{id}}' },
        ]);
    });

    it('takes what the document brings where nothing held a variable', () => {
        expect(rowsKeepingVariables([row('mine')], [row('')], () => ID)).toEqual([row('')]);
        expect(rowsKeepingVariables([], [row('')], () => undefined)).toEqual([row('')]);
    });

    it('keeps every row of a list the document could not write', () => {
        const held = [row('{{a}}', 'id'), row('lit', 'id'), row('x', 'other')];
        const brought = [row('', 'id'), row('y', 'other')];

        expect(rowsKeepingVariables(held, brought, () => undefined)).toEqual([
            row('{{a}}', 'id'),
            row('lit', 'id'),
            row('y', 'other'),
        ]);
    });
});

describe('a text the document only stands in for', () => {
    const held = '{"id": "{{id}}", "tags": ["{{a}}", "b"], "name": "n"}';

    it('is kept as written while only stand ins differ', () => {
        const brought = '{"id":"abcd1234","tags":["abcd1234","b"],"name":"n"}';

        expect(textKeepingVariables(held, brought, BOOK)).toBe(held);
    });

    it('takes field by field what the document says of its own', () => {
        const brought = '{"id":"abcd1234","tags":["own","b"],"name":"m","new":1}';

        expect(JSON.parse(textKeepingVariables(held, brought, BOOK))).toEqual({
            id: '{{id}}',
            tags: ['own', 'b'],
            name: 'm',
            new: 1,
        });
    });

    it('is what the document brings when no variable was held', () => {
        expect(textKeepingVariables('{"id":"1"}', '{"id":"2"}', BOOK)).toBe('{"id":"2"}');
    });

    it('is kept when it is not JSON and the document writes the example of the schema', () => {
        expect(textKeepingVariables('{{id}}', 'abcd1234', ID)).toBe('{{id}}');
        expect(textKeepingVariables('{{id}}', 'own', ID)).toBe('own');
        expect(textKeepingVariables('<a>{{id}}</a>', '<a>1</a>', undefined)).toBe('<a>1</a>');
    });

    it('is kept when the document tells it by an example of a level above', () => {
        const schema = {
            type: 'object',
            properties: { clave: { type: 'string' } },
            examples: [{ clave: 'x' }],
        };
        const written = '{"clave": "{{clave}}"}';

        expect(textKeepingVariables(written, '{"clave":"x"}', schema)).toBe(written);
    });
});

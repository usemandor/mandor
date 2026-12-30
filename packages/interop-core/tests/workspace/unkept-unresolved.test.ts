import { describe, expect, it } from 'vitest';

import { detailLossesOf } from '../../src/workspace/unkept-details.js';
import { holdsUnwrittenExample } from '../../src/workspace/unkept-unresolved.js';
import { NO_PARTS } from '../../src/workspace/unkept-rows.js';

const WHOLE = '{"type":"integer"}';
const NOTE = ['unresolvedExamples'];

function noteOf(request: Record<string, unknown>) {
    return detailLossesOf(request, { unresolvedExample: 'unresolvedExamples' });
}

function row(value: string, extra: Record<string, unknown> = {}) {
    return { key: 'a', value, enabled: true, ...extra };
}

describe('an example the document cannot write with a variable left in it', () => {
    it.each([
        ['a row whose schema takes no text', { query: [row('{{a}}', { schema: WHOLE })] }],
        [
            'a row whose type takes no text',
            { headers: [row('{{a}}', { meta: { type: 'number' } })] },
        ],
        [
            'an item of a list',
            { query: [row('1,{{a}}', { schema: `{"type":"array","items":${WHOLE}}` })] },
        ],
        ['a body', { body: { type: 'json', content: '{"a": {{a}}}' }, bodySchema: WHOLE }],
        [
            'a form against the schema of the request',
            {
                body: { type: 'form', fields: [row('{{a}}')] },
                bodySchema: `{"type":"object","properties":{"a":${WHOLE}}}`,
            },
        ],
        ['a saved answer', { examples: [{ body: '"{{a}}"', schema: WHOLE }] }],
    ])('tells of %s', (_name, request) => {
        expect(noteOf(request)).toEqual(NOTE);
    });

    it.each([
        ['a text that takes it', { query: [row('{{a}}', { schema: '{"type":"string"}' })] }],
        ['a value that is none', { query: [row('x', { schema: WHOLE, meta: 'no' })] }],
        [
            'a form field switched off',
            { body: { fields: [row('{{a}}', { enabled: false, schema: WHOLE })] } },
        ],
        ['a saved answer with no schema', { examples: [{ body: '{{a}}' }] }],
    ])('says nothing of %s', (_name, request) => {
        expect(noteOf(request)).toEqual([]);
    });
});

describe('a variable where the document already shows an example of the schema', () => {
    const LISTED = '{"type":"string","pattern":"^L-","examples":["L-1"]}';
    const FIELD = `{"type":"object","properties":{"a":${LISTED}}}`;

    it.each([
        ['a row', { query: [row('{{a}}', { schema: LISTED })] }],
        [
            'an item of a list',
            { query: [row('1,{{a}}', { schema: `{"type":"array","items":${LISTED}}` })] },
        ],
        [
            'a field of a body',
            { body: { type: 'json', content: '{"a":"{{a}}"}' }, bodySchema: FIELD },
        ],
        [
            'a whole body with an example at its root',
            {
                body: { type: 'json', content: '{"a":"{{a}}"}' },
                bodySchema:
                    '{"type":"object","properties":{"a":{"pattern":"^L-"}},"example":{"a":"L-1"}}',
            },
        ],
        ['a saved answer', { examples: [{ body: '{"a":"{{a}}"}', schema: FIELD }] }],
    ])('says nothing of %s', (_name, request) => {
        expect(noteOf(request)).toEqual([]);
    });

    it('follows the model a schema calls by name', () => {
        const request = {
            body: { type: 'json', content: '{"a":"{{a}}"}' },
            bodySchema: '{"$ref":"Book"}',
        };
        const lost = { unresolvedExample: 'unresolvedExamples' } as const;

        expect(detailLossesOf(request, lost, new Map([['Book', FIELD]]))).toEqual([]);
        expect(
            detailLossesOf(
                request,
                lost,
                new Map([['Book', FIELD.replace(',"examples":["L-1"]', '')]]),
            ),
        ).toEqual(NOTE);
    });

    it('still tells of a body whose other field has no example to show', () => {
        const schema = `{"type":"object","properties":{"a":${LISTED},"b":${WHOLE}}}`;
        const body = { type: 'json', content: '{"a":"{{a}}","b":"{{b}}"}' };

        expect(noteOf({ body, bodySchema: schema })).toEqual(NOTE);
    });
});

describe('the models of an outline', () => {
    it('are read once for all the requests that ask them', () => {
        let reads = 0;
        const models = new (class extends Map<string, string> {
            override [Symbol.iterator]() {
                reads += 1;

                return super[Symbol.iterator]();
            }
        })();
        const held = {
            ...NO_PARTS,
            query: [
                {
                    key: 'a',
                    value: '{{a}}',
                    enabled: true,
                    description: '',
                    contentType: '',
                    schema: '{"$ref":"Id"}',
                },
            ],
            bodySchema: '',
            examples: [],
        };

        models.set('Id', '{"type":"integer"}');

        for (let request = 0; request < 20; request += 1) {
            expect(holdsUnwrittenExample(held, models)).toBe(true);
        }

        expect(reads).toBe(1);
    });
});

import { describe, expect, it } from 'vitest';

import { detailLossesOf } from '../../src/workspace/unkept-details.js';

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

import { describe, expect, it } from 'vitest';

import { wsBindingOf } from '../../src/workspace/connection-binding.js';

const SENT = {
    headers: [
        {
            key: 'X-Page',
            value: '',
            enabled: true,
            required: true,
            description: 'Page.',
            meta: { type: 'integer' as const },
        },
        { key: 'X-Off', value: '1', enabled: false },
        { key: '', value: 'half typed', enabled: true },
    ],
    params: [{ key: 'q', value: 'a', enabled: true, schema: '{"minLength":1}' }],
};

describe('the ws binding of a channel', () => {
    it('says the rows its connections send, each with its schema', () => {
        expect(wsBindingOf([SENT, SENT])).toEqual({
            bindings: {
                ws: {
                    headers: {
                        type: 'object',
                        properties: { 'X-Page': { type: 'integer', description: 'Page.' } },
                        required: ['X-Page'],
                    },
                    query: {
                        type: 'object',
                        properties: { q: { type: 'string', minLength: 1, default: 'a' } },
                    },
                    bindingVersion: '0.1.0',
                },
            },
        });
    });

    it('is none when the connections send different rows, or none', () => {
        expect(wsBindingOf([SENT, { headers: [] }])).toEqual({});
        expect(wsBindingOf([{ headers: [] }])).toEqual({});
        expect(wsBindingOf([])).toEqual({});
    });
});

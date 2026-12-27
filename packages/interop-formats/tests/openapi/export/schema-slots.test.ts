import { describe, expect, it } from 'vitest';

import { mapSchemaSlots } from '../../../src/openapi/export/schema-slots.js';

describe('the schemas the operations of a document show', () => {
    it('leaves a response that is no object as it is', () => {
        const paths = { '/a': { get: { responses: { '200': 'x' } } } };

        expect(mapSchemaSlots(paths, () => 'other')).toEqual(paths);
    });

    it('are those of parameters, bodies, answers and headers, each told its name', () => {
        const paths = {
            '/a': {
                get: {
                    parameters: [{ name: 'q', schema: 1 }, { $ref: 'x' }],
                    requestBody: { content: { 'a/b': { schema: 2 }, 'c/d': {} } },
                    responses: {
                        '200': {
                            content: { 'a/b': { schema: 3 } },
                            headers: { 'X-A': { schema: 4 } },
                        },
                        '204': { description: 'x' },
                    },
                },
                summary: 'none of it',
            },
        };
        const seen: unknown[] = [];
        const written = mapSchemaSlots(paths, (schema, label) => {
            seen.push([schema, label]);

            return schema;
        });

        expect(written).toEqual(paths);
        expect(seen).toEqual([
            [1, 'q'],
            [2, undefined],
            [3, undefined],
            [4, 'X-A'],
        ]);
    });
});

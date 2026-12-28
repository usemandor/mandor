import { describe, expect, it } from 'vitest';

import { responsesIn, roundTripped } from '../support/answered.js';

const TEXT = { type: 'string' };

describe('the words and the schema of a response header', () => {
    it('keep the words and the schema of a header, called by reference or not', async () => {
        const { examples, again } = await roundTripped({
            openapi: '3.1.0',
            info: { title: 't', version: '1' },
            paths: {
                '/pets': {
                    get: {
                        responses: {
                            '200': {
                                description: 'OK',
                                headers: {
                                    'X-Trace': { $ref: '#/components/headers/Trace' },
                                    'X-Plain': { description: 'Just words', schema: TEXT },
                                },
                            },
                        },
                    },
                },
            },
            components: {
                headers: {
                    Trace: {
                        description: 'The call',
                        schema: { $ref: '#/components/schemas/Id' },
                    },
                },
                schemas: { Id: { type: 'string', format: 'uuid' } },
            },
        });

        expect(examples[0]?.headers).toEqual([
            {
                name: 'X-Trace',
                value: '',
                description: 'The call',
                schema: JSON.stringify({ $ref: 'Id' }, null, 2),
            },
            { name: 'X-Plain', value: '', description: 'Just words' },
        ]);
        expect(responsesIn(again)).toMatchObject({
            '200': {
                headers: {
                    'X-Trace': {
                        description: 'The call',
                        schema: { $ref: '#/components/schemas/Id' },
                    },
                    'X-Plain': { description: 'Just words', schema: TEXT },
                },
            },
        });
    });
});

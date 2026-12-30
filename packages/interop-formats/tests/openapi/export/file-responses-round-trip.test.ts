import { describe, expect, it } from 'vitest';

import { responsesIn, roundTripped } from '../support/answered.js';

/** A document of one operation that answers 200 with this content. */
function answering(openapi: string, content: Record<string, unknown>): Record<string, unknown> {
    const responses = { '200': { description: 'The file', content } };

    return {
        openapi,
        info: { title: 'Shop', version: '1' },
        paths: { '/pets': { get: { responses } } },
    };
}

const BINARY = { schema: { type: 'string', format: 'binary' } };

describe('a response that is a file', () => {
    it.each(['3.0.3', '3.1.0'])(
        'keeps its type and its words with no body made up, in %s',
        async (version) => {
            const { examples, again } = await roundTripped(answering(version, { 'image/png': {} }));

            expect(examples).toEqual([
                {
                    name: '200',
                    status: '200',
                    contentType: 'image/png',
                    body: '',
                    description: 'The file',
                },
            ]);
            expect(responsesIn(again)).toEqual({
                '200': { description: 'The file', content: { 'image/png': {} } },
            });
        },
    );

    it.each(['3.0.3', '3.1.0'])('is not lost as a binary string, in %s', async (version) => {
        const { examples, again } = await roundTripped(
            answering(version, { 'application/pdf': BINARY }),
        );

        expect(examples).toMatchObject([{ contentType: 'application/pdf', body: '' }]);
        expect(responsesIn(again)).toMatchObject({
            '200': { description: 'The file', content: { 'application/pdf': {} } },
        });
        expect(JSON.stringify(responsesIn(again))).not.toContain('example');
    });
});

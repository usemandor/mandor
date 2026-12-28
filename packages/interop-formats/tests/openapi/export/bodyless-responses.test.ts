import { describe, expect, it } from 'vitest';

import { asRecord } from '@mandor/interop-core';
import { documentAnswering, exampleOf, responsesIn, roundTripped } from '../support/answered.js';
import { errorsOf } from '../support/strictly-valid.js';

/** A response with no content, as the apps keep one: the type they fill in, and nothing in it. */
function empty(status: string, name = status) {
    return exampleOf({ name, status, body: '' });
}

describe('a response with no body in an OpenAPI document', () => {
    it.each(['204', '304', '101', '1xx'])('writes no content under %s', async (status) => {
        const document = documentAnswering(empty(status));

        const [only] = Object.values(responsesIn(document));

        expect(Object.keys(asRecord(only))).toEqual(['description']);
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('writes no content for a body left empty with no schema, under any code', () => {
        expect(responsesIn(documentAnswering(empty('201')))).toEqual({
            '201': { description: 'Created' },
        });
    });

    it('writes no content under a code that forbids a body, even one somebody typed', () => {
        const document = documentAnswering(exampleOf({ status: '204', name: '204' }));

        expect(responsesIn(document)).toEqual({ '204': { description: 'No Content' } });
    });

    it('keeps an empty body that answers to a schema', () => {
        const schema = JSON.stringify({ type: 'string' });
        const document = documentAnswering(exampleOf({ body: '', schema }));

        expect(responsesIn(document)).toMatchObject({
            '200': { content: { 'application/json': { schema: { type: 'string' } } } },
        });
    });

    it('leaves out the empty one beside an answer that does say something', () => {
        const document = documentAnswering(
            exampleOf({ name: 'full' }),
            exampleOf({ name: 'none', body: '' }),
        );

        expect(responsesIn(document)).toMatchObject({
            '200': {
                content: { 'application/json': { examples: { full: { value: { id: 1 } } } } },
            },
        });
        expect(JSON.stringify(responsesIn(document))).not.toContain('"none"');
    });

    it('comes back as an example with no body, and out the same', async () => {
        const first = documentAnswering({
            ...empty('204'),
            headers: [{ name: 'ETag', value: 'v1' }],
        });
        const { examples, again } = await roundTripped(first);

        expect(examples).toEqual([
            {
                name: '204',
                status: '204',
                contentType: '',
                body: '',
                headers: [{ name: 'ETag', value: 'v1' }],
            },
        ]);
        expect(responsesIn(again)).toEqual(responsesIn(first));
    });

    it('comes back once per example its headers name', async () => {
        const first = documentAnswering(
            { ...empty('204', 'one'), headers: [{ name: 'ETag', value: 'v1' }] },
            { ...empty('204', 'two'), headers: [{ name: 'ETag', value: 'v2' }] },
        );
        const { examples } = await roundTripped(first);

        expect(examples.map(({ name }) => name)).toEqual(['one', 'two']);
    });
});

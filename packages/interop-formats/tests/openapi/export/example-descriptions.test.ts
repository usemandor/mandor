import { describe, expect, it } from 'vitest';

import { documentAnswering, exampleOf, responsesIn, roundTripped } from '../support/answered.js';
import { errorsOf } from '../support/strictly-valid.js';

const JSON_TYPE = 'application/json';

describe('the description of an example in an OpenAPI document', () => {
    it('is the description of the response when the code has one example', async () => {
        const document = documentAnswering(exampleOf({ description: 'The pet' }));

        expect(responsesIn(document)).toEqual({
            '200': {
                description: 'The pet',
                content: { [JSON_TYPE]: { schema: {}, example: { id: 1 } } },
            },
        });
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('is told by each example when the code has several, under their names', async () => {
        const document = documentAnswering(
            exampleOf({ name: 'one', description: 'First' }),
            exampleOf({ name: 'two', description: 'Second' }),
        );

        expect(responsesIn(document)).toMatchObject({
            '200': {
                description: 'First\n\nSecond',
                content: {
                    [JSON_TYPE]: {
                        examples: {
                            one: { description: 'First', value: { id: 1 } },
                            two: { description: 'Second', value: { id: 1 } },
                        },
                    },
                },
            },
        });
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('says for the response what every answer says, each text once', () => {
        const same = documentAnswering(
            exampleOf({ name: 'one', description: 'No such pet' }),
            exampleOf({ name: 'two', description: 'No such pet' }),
        );
        const some = documentAnswering(
            exampleOf({ name: 'one', description: 'First' }),
            exampleOf({ name: 'two' }),
        );

        expect(responsesIn(same)).toMatchObject({ '200': { description: 'No such pet' } });
        expect(responsesIn(some)).toMatchObject({ '200': { description: 'one; two' } });
    });

    it('leaves the response to the text written for the code', () => {
        const several = documentAnswering(
            exampleOf({ name: 'one' }),
            exampleOf({ name: 'two', responseDescription: 'The pets' }),
        );
        const lone = documentAnswering(
            exampleOf({ description: 'This one', responseDescription: 'The code' }),
        );

        expect(responsesIn(several)).toMatchObject({ '200': { description: 'The pets' } });
        expect(responsesIn(lone)).toMatchObject({
            '200': {
                description: 'The code',
                content: { [JSON_TYPE]: { examples: { '200': { description: 'This one' } } } },
            },
        });
    });

    it.each([
        ['one example', [exampleOf({ description: 'The pet' })]],
        ['one example and its code', [exampleOf({ description: 'a', responseDescription: 'b' })]],
        [
            'several',
            [
                exampleOf({ name: 'one', description: 'First', responseDescription: 'Both' }),
                exampleOf({ name: 'two', description: 'Second' }),
            ],
        ],
        [
            'several that each say something',
            [
                exampleOf({ name: 'one', description: 'First' }),
                exampleOf({ name: 'two', description: 'Second' }),
            ],
        ],
        [
            'two types that each say something',
            [
                exampleOf({ description: 'As JSON' }),
                exampleOf({ description: 'As XML', contentType: 'application/xml', body: '<a/>' }),
            ],
        ],
        ['one with a name of its own', [exampleOf({ name: 'A pet' })]],
        [
            'one with no body',
            [exampleOf({ name: '204', status: '204', body: '', description: 'Gone' })],
        ],
    ])('comes back with %s, and out the same', async (_name, responses) => {
        const first = documentAnswering(...responses);
        const { examples, again } = await roundTripped(first);

        expect(examples.map((each) => [each.description, each.responseDescription])).toEqual(
            responses.map((each) => [each.description, each.responseDescription]),
        );
        expect(responsesIn(again)).toEqual(responsesIn(first));
    });

    it('takes what a document says of a response as the description of its example', async () => {
        const { examples } = await roundTripped({
            openapi: '3.1.0',
            info: { title: 't', version: '1' },
            paths: {
                '/pets': {
                    get: {
                        responses: {
                            '200': {
                                description: 'Successful response',
                                content: { [JSON_TYPE]: { example: { id: 1 } } },
                            },
                            '404': { description: '' },
                        },
                    },
                },
            },
        });

        expect(examples).toMatchObject([
            { status: '200', description: 'Successful response' },
            { status: '404', contentType: '', body: '' },
        ]);
        expect(examples[1]).not.toHaveProperty('description');
    });
});

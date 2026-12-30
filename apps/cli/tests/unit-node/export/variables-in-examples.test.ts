import { describe, expect, it } from 'vitest';

import { variablesInExamples } from '../../../src/export/variables-in-examples.js';

function answered(media: Record<string, unknown>): Record<string, unknown> {
    return { responses: { '200': { content: { 'application/json': media } } } };
}

describe('variables an OpenAPI shows in its examples', () => {
    it('names each with the operations that show it, wherever the example is written', () => {
        const document = {
            paths: {
                '/books/{bookId}': {
                    get: {
                        parameters: [{ name: 'bookId', in: 'path', example: '{{bookId}}' }],
                        ...answered({ examples: { Found: { value: { id: '{{bookId}}' } } } }),
                    },
                    put: {
                        requestBody: {
                            content: { 'application/json': { example: { '{{key}}': 1 } } },
                        },
                    },
                },
                '/loans': {
                    parameters: [{ name: 'X-Branch', in: 'header', example: '{{branch}}' }],
                    post: { responses: { '201': { $ref: '#/components/responses/Lent' } } },
                },
            },
            components: {
                responses: {
                    Lent: { content: { 'application/json': { example: { by: '{{who}}' } } } },
                },
            },
        };

        expect(variablesInExamples('openapi', [document])).toEqual({
            names: ['bookId', 'key', 'branch', 'who'],
            where: ['GET /books/{bookId}', 'PUT /books/{bookId}', '/loans', 'POST /loans'],
        });
    });

    it('says nothing of a variable declared by a server, or written outside an example', () => {
        const document = {
            servers: [{ url: '{scheme}://api.test', variables: { scheme: { default: 'https' } } }],
            paths: {
                '/books': {
                    get: {
                        description: 'Pass {{token}}',
                        ...answered({ example: { id: 7 }, schema: { default: '{{bookId}}' } }),
                    },
                },
            },
        };

        expect(variablesInExamples('openapi', [document])).toBeUndefined();
    });

    it('reads a property called example as a schema, and a schema that calls itself once', () => {
        const Node = {
            properties: {
                example: { type: 'string', description: 'like {{this}}', example: 'a' },
                next: { $ref: '#/components/schemas/Node' },
            },
        };
        const document = {
            paths: {
                '/nodes': { get: answered({ schema: { $ref: '#/components/schemas/Node' } }) },
            },
            components: { schemas: { Node } },
        };

        expect(variablesInExamples('openapi', [document])).toBeUndefined();
    });

    it('names the first operations and counts the rest', () => {
        const paths = Object.fromEntries(
            Array.from({ length: 22 }, (_each, index) => [
                `/p${String(index)}`,
                { get: answered({ example: '{{a}}' }) },
            ]),
        );

        const shown = variablesInExamples('openapi', [{ paths }]);

        expect(shown?.where).toHaveLength(20);
        expect(shown?.more).toBe(2);
    });
});

describe('variables an AsyncAPI shows in its examples', () => {
    it('names each with its channel and message, a shared message and a parameter included', () => {
        const document = {
            channels: {
                chat: {
                    parameters: { room: { examples: ['{{room}}'] } },
                    messages: {
                        join: {
                            examples: [{ name: 'a', payload: { nick: '{{nick}}' } }],
                        },
                        leave: { $ref: '#/components/messages/Leave' },
                    },
                },
            },
            components: {
                messages: { Leave: { examples: [{ headers: { trace: '{{trace}}' } }] } },
            },
        };

        expect(variablesInExamples('asyncapi', [document])).toEqual({
            names: ['room', 'nick', 'trace'],
            where: ['chat', 'chat/join', 'chat/leave'],
        });
    });

    it('says nothing of a format whose reader fills {{name}}', () => {
        const paths = { '/a': { get: answered({ example: '{{a}}' }) } };

        expect(variablesInExamples('postman', [{ paths }])).toBeUndefined();
    });
});

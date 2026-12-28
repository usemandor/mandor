import { describe, expect, it } from 'vitest';

import { createRequestItem } from '../../src/request/create-request-item.js';
import { graphqlRequestItemSchema } from '../../src/request/graphql-request-item-schema.js';
import { requestItemBody } from '../../src/request/request-item-body.js';
import { sendableItemBody } from '../../src/request/sendable-item-body.js';

describe('the keys a sendable item writes', () => {
    it('writes a request of HTTP as a request writes it', () => {
        const request = { ...createRequestItem({ name: 'a' }), url: '{{baseUrl}}/a' };

        expect(sendableItemBody({ kind: 'request', ...request })).toEqual(requestItemBody(request));
    });

    it('writes the operation and the saved schema of a GraphQL request where HTTP writes its body', () => {
        const item = graphqlRequestItemSchema.parse({
            name: 'pedidos',
            url: '{{baseUrl}}/graphql',
            graphql: { query: '{ orders { id } }', variables: '{"n":1}' },
            schema: 'shop',
        });
        const body = sendableItemBody({ kind: 'graphql', ...item });

        expect(Object.keys(body)).toEqual([
            'url',
            'query',
            'headers',
            'pathParams',
            'graphql',
            'schema',
            'examples',
            'notInheritedResponses',
            'settings',
            'description',
            'scripts',
            'auth',
        ]);
        expect(body).toMatchObject({
            url: '{{baseUrl}}/graphql',
            graphql: { query: '{ orders { id } }', variables: '{"n":1}' },
            schema: 'shop',
        });
    });

    it('leaves the schema out of the file when introspection rules', () => {
        const item = graphqlRequestItemSchema.parse({ name: 'pedidos' });

        expect(sendableItemBody({ kind: 'graphql', ...item })['schema']).toBeUndefined();
    });
});

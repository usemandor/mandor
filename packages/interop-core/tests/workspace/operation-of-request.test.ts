import { describe, expect, it } from 'vitest';

import type { CollectionItem, ConcreteAuth } from '@mandor/schema';

import { operationOfRequest } from '../../src/workspace/operation-of-request.js';

function requestItem(body: Record<string, unknown> = {}): CollectionItem {
    return {
        kind: 'request',
        name: 'listaMascotas',
        tags: [],
        body: {
            method: 'GET',
            url: '{{baseUrl}}/pets',
            query: [],
            headers: [],
            pathParams: [],
            body: { type: 'none' },
            examples: [],
            settings: {
                timeoutMs: 30_000,
                followRedirects: true,
                maxRedirects: 5,
                validateTls: true,
            },
            ...body,
        },
    };
}

function context(
    defaultSecurity: string[] = [],
    nameOf: (auth: ConcreteAuth) => string | null = () => null,
) {
    return { nameOf, defaultSecurity };
}

describe('one request as the operation it sends', () => {
    it('speaks the path of the url, the method and the tag of its folder', () => {
        const operation = operationOfRequest(requestItem(), { name: 'mascotas' }, context());

        expect(operation.channel).toBe('/pets');
        expect(operation.direction).toBe('outgoing');
        expect(operation.message).toBeUndefined();
        expect(operation.security).toEqual([]);
        expect(operation.http).toMatchObject({
            method: 'GET',
            path: '/pets',
            summary: 'listaMascotas',
            tags: ['mascotas'],
        });
        expect(operation.http?.parameters).toEqual([]);
    });

    it('says the summary the request keeps, which is no loose key of it', () => {
        const operation = operationOfRequest(
            requestItem({ summary: 'List every pet' }),
            null,
            context(),
        );

        expect(operation.http?.summary).toBe('List every pet');
        expect(operation.extras).not.toHaveProperty('summary');
    });

    it.each(['/pets', 'GET /pets', 'get /Pets'])(
        'says no summary for a request whose name, "%s", is only its route',
        (name) => {
            const operation = operationOfRequest({ ...requestItem(), name }, null, context());

            expect(operation.http?.summary).toBeUndefined();
        },
    );

    it('says the tag of the folder first, then the ones of the item, once each', () => {
        const item = { ...requestItem(), tags: ['beta', 'mascotas'] };
        const operation = operationOfRequest(item, { name: 'mascotas' }, context());

        expect(operation.http?.tags).toEqual(['mascotas', 'beta']);
    });

    it('takes two spellings of one tag for one, in the words of the folder', () => {
        const item = { ...requestItem(), tags: ['pedidos', 'Beta', 'beta'] };
        const operation = operationOfRequest(item, { name: 'Pedidos' }, context());

        expect(operation.http?.tags).toEqual(['Pedidos', 'Beta']);
    });

    it('names no tag for a request at the top of the collection', () => {
        const operation = operationOfRequest(requestItem(), null, context());

        expect(operation.http?.tags).toEqual([]);
    });

    it('carries the examples of the request as the responses the document shows', () => {
        const operation = operationOfRequest(
            requestItem({
                examples: [
                    { name: '200', status: '200', contentType: 'application/json', body: '[]' },
                ],
            }),
            null,
            context(),
        );

        expect(operation.http?.responses).toEqual([
            { name: '200', status: '200', contentType: 'application/json', body: '[]' },
        ]);
    });

    it('carries the schema of the answer of each example', () => {
        const example = { name: '200', status: '200', contentType: 'application/json', body: '[]' };
        const operation = operationOfRequest(
            requestItem({ examples: [{ ...example, schema: '{"type":"array"}' }] }),
            null,
            context(),
        );

        expect(operation.http?.responses).toEqual([{ ...example, schema: '{"type":"array"}' }]);
        expect(operation.extras).toEqual({ 'x-mandor-name': 'listaMascotas' });
    });

    it('carries what each example says of itself and of its status', () => {
        const example = { name: '200', status: '200', contentType: 'application/json', body: '[]' };
        const said = { ...example, description: 'The list', responseDescription: 'Every answer' };
        const operation = operationOfRequest(requestItem({ examples: [said] }), null, context());

        expect(operation.http?.responses).toEqual([said]);
    });

    /** The interop schema is strict: what an example grew for the tree must not cross into it. */
    it('leaves out of the responses what only the example knows', () => {
        const operation = operationOfRequest(
            requestItem({
                examples: [
                    {
                        name: '200',
                        status: '200',
                        contentType: 'application/json',
                        body: '[]',
                        headers: [{ name: 'x-a', value: '1' }],
                        request: { headers: [] },
                    },
                ],
            }),
            null,
            context(),
        );

        expect(operation.http?.responses).toEqual([
            {
                name: '200',
                status: '200',
                contentType: 'application/json',
                body: '[]',
                headers: [{ name: 'x-a', value: '1' }],
            },
        ]);
    });

    it.each([
        ['no auth', { type: 'none' } satisfies ConcreteAuth, ['bearerAuth'], [] as string[] | null],
        ['own schema', { type: 'bearer', token: 't' } satisfies ConcreteAuth, [], ['bearerAuth']],
    ])('answers %s as the item asks it', (_name, auth, defaultSecurity, expected) => {
        const operation = operationOfRequest(
            requestItem({ auth }),
            null,
            context(defaultSecurity, () => 'bearerAuth'),
        );

        expect(operation.http?.security).toEqual(expected);
    });

    /** Saying nothing would ask for the credential of the document, which this request never sends. */
    it('asks for none where the document has no scheme for the auth of the item', () => {
        const signed = {
            type: 'awsv4',
            accessKeyId: 'a',
            secretAccessKey: 's',
        } satisfies ConcreteAuth;
        const securityWith = (defaultSecurity: string[]): unknown =>
            operationOfRequest(
                requestItem({ auth: signed }),
                null,
                context(defaultSecurity, () => null),
            ).http?.security;

        expect(securityWith(['bearerAuth'])).toEqual([]);
        expect(securityWith([])).toBeNull();
    });

    it('says the no-auth the item asks for, even when the default says it too', () => {
        const operation = operationOfRequest(
            requestItem({ auth: { type: 'none' } }),
            null,
            context([], () => 'bearerAuth'),
        );

        expect(operation.http?.security).toEqual([]);
    });

    it('keeps quiet for a no-auth the item inherits and the default already says', () => {
        const folder = { name: 'mascotas', auth: { type: 'none' } satisfies ConcreteAuth };
        const operation = operationOfRequest(
            requestItem(),
            folder,
            context([], () => 'bearerAuth'),
        );

        expect(operation.http?.security).toBeNull();
    });

    it('inherits the folder the item defers to', () => {
        const folder = {
            name: 'mascotas',
            auth: { type: 'bearer', token: 't' } satisfies ConcreteAuth,
        };

        const operation = operationOfRequest(
            requestItem(),
            folder,
            context([], () => 'bearerAuth'),
        );

        expect(operation.http?.security).toEqual(['bearerAuth']);
    });

    it('answers inherit for a chain nobody fills', () => {
        const operation = operationOfRequest(requestItem(), null, context());

        expect(operation.http?.security).toBeNull();
    });

    it('answers inherit when the chain repeats the default', () => {
        const operation = operationOfRequest(
            requestItem({ auth: { type: 'bearer', token: 't' } }),
            null,
            context(['bearerAuth'], () => 'bearerAuth'),
        );

        expect(operation.http?.security).toBeNull();
    });

    it('keeps what the body holds that no request field claimed', () => {
        const operation = operationOfRequest(
            requestItem({ operationId: 'listPets', 'x-interno': true }),
            null,
            context(),
        );

        expect(operation.extras).toEqual({
            operationId: 'listPets',
            'x-interno': true,
            'x-mandor-name': 'listaMascotas',
        });
    });

    it('keeps its name beside as the person wrote it, over a loose key that says another', () => {
        const operation = operationOfRequest(
            requestItem({ 'x-mandor-name': 'Old name' }),
            null,
            context(),
        );

        expect(operation.extras).toEqual({ 'x-mandor-name': 'listaMascotas' });
    });

    it('lets no field of a GraphQL request ride as a loose key: its operation, its schema, its scripts', () => {
        const item: CollectionItem = {
            kind: 'graphql',
            name: 'consulta',
            tags: [],
            body: {
                url: '{{baseUrl}}/graphql',
                graphql: { query: '{ __typename }', variables: '', operationName: 'Tipo' },
                schema: 'tienda',
                scripts: {
                    onBeforeRequest: { source: 'mandor.variables.set("g", 1);', enabled: true },
                },
                operationId: 'consulta',
            },
        };

        const operation = operationOfRequest(item, null, context());

        expect(operation.extras).toEqual({ operationId: 'consulta', 'x-mandor-name': 'consulta' });
    });
});

describe('the path of an operation with `:name` parameters', () => {
    it('writes in braces the ones a row names, and leaves the rest as written', () => {
        const item = requestItem({
            url: '{{baseUrl}}/pets/:petId/:other/x:batchGet',
            pathParams: [{ key: 'petId', value: '7', enabled: true }],
        });

        const operation = operationOfRequest(item, null, {
            nameOf: () => null,
            defaultSecurity: [],
        });

        expect(operation.http?.path).toBe('/pets/{petId}/:other/x:batchGet');
        expect(operation.channel).toBe('/pets/{petId}/:other/x:batchGet');
    });
});

import type {
    HttpSend,
    RequestExample,
    ResponseCookie,
    SendableBody,
    ResponseHeader,
} from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { examplesOfOpenCollection } from '../../../src/bruno/document/read-oc-example.js';
import { examplesDocumentOf } from '../../../src/bruno/export/examples-document.js';
import { examplesOf } from '../../../src/bruno/import/examples-of.js';

const REQUEST: HttpSend = {
    name: 'Pide',
    method: 'POST',
    url: 'https://x/a',
    query: [],
    headers: [],
    pathParams: [],
    body: { type: 'none' },
    examples: [],
    settings: {},
};

const EXAMPLE: RequestExample<SendableBody> = {
    name: 'Creado',
    status: '201',
    contentType: 'application/json',
    body: '{}',
};

function withExamples(...examples: RequestExample<SendableBody>[]): HttpSend {
    return { ...REQUEST, examples };
}

function documentOf(example: RequestExample<SendableBody>): Record<string, unknown> {
    const { examples } = examplesDocumentOf(withExamples(example)) as {
        examples: Record<string, unknown>[];
    };

    return examples[0] ?? {};
}

describe('the examples of a request in OpenCollection', () => {
    it('writes no key for a request with none', () => {
        expect(examplesDocumentOf(REQUEST)).toEqual({});
    });

    /** The kind of the body says a plain type: a header would read back as one the answer had. */
    it('writes the answer and its body by kind, the kind saying a plain type alone', () => {
        expect(documentOf(EXAMPLE)).toEqual({
            name: 'Creado',
            response: {
                status: 201,
                headers: [],
                body: { type: 'json', data: '{}' },
            },
        });
    });

    it('writes among the headers a type no kind of body says', () => {
        expect(
            documentOf({ ...EXAMPLE, contentType: 'application/problem+json' })['response'],
        ).toMatchObject({
            headers: [{ name: 'Content-Type', value: 'application/problem+json' }],
            body: { type: 'json' },
        });
    });

    it.each([
        ['text/html', 'html'],
        ['application/xml', 'xml'],
        ['text/csv', 'text'],
    ])('names %s a body of kind %s', (contentType, type) => {
        expect(documentOf({ ...EXAMPLE, contentType })['response']).toMatchObject({
            body: { type },
        });
    });

    it('does not repeat a type the headers already say, and says none when it has none', () => {
        const headers: ResponseHeader[] = [{ name: 'content-type', value: 'text/csv' }];

        expect(documentOf({ ...EXAMPLE, headers })['response']).toMatchObject({
            headers: [{ name: 'content-type', value: 'text/csv' }],
        });
        expect(documentOf({ ...EXAMPLE, contentType: '' })['response']).toMatchObject({
            headers: [],
        });
    });

    it('leaves unsaid a status that is not a number', () => {
        expect(documentOf({ ...EXAMPLE, status: 'default' })['response']).not.toHaveProperty(
            'status',
        );
    });

    it('writes its cookies as the headers that set them', () => {
        const cookies: ResponseCookie[] = [
            {
                name: 'sid',
                value: '1',
                domain: 'x',
                path: '/',
                expires: 'mañana',
                httpOnly: true,
                secure: true,
                sameSite: 'lax',
            },
            { name: 'plain', value: '2', httpOnly: false, secure: false },
        ];
        const { response } = documentOf({ ...EXAMPLE, cookies }) as {
            response: { headers: { name: string; value: string }[] };
        };

        expect(response.headers).toEqual([
            {
                name: 'Set-Cookie',
                value: 'sid=1; Domain=x; Path=/; Expires=mañana; HttpOnly; Secure; SameSite=lax',
            },
            { name: 'Set-Cookie', value: 'plain=2' },
        ]);
    });

    /** A response kept as it came already sets its cookies in its headers: they are not set twice. */
    it('does not write again a cookie a Set-Cookie header of the answer already sets', () => {
        const cookies: ResponseCookie[] = [
            { name: 'sid', value: '1', domain: 'x', httpOnly: true, secure: false },
            { name: 'otra', value: '2', httpOnly: false, secure: false },
        ];
        const headers: ResponseHeader[] = [
            { name: 'set-cookie', value: 'sid=1; Domain=x; HttpOnly' },
        ];
        const { response } = documentOf({ ...EXAMPLE, headers, cookies }) as {
            response: { headers: { name: string; value: string }[] };
        };

        expect(response.headers).toEqual([
            { name: 'set-cookie', value: 'sid=1; Domain=x; HttpOnly' },
            { name: 'Set-Cookie', value: 'otra=2' },
        ]);
    });

    /**
     * The app keeps a cookie as the jar does: the host and the path asked when the line names
     * none, the moment a `Max-Age` ends. A line that says less, or what has no field, gives back
     * another cookie or none, so the cookie is written again, whole.
     */
    it('writes again a cookie whose Set-Cookie header does not read as it', () => {
        const cookies: ResponseCookie[] = [
            { name: 'sid', value: '1', domain: 'x', path: '/', httpOnly: true, secure: false },
            {
                name: 'carro',
                value: '7',
                domain: 'x',
                path: '/',
                expires: '2031-01-01T00:00:00.000Z',
                httpOnly: false,
                secure: false,
            },
        ];
        const headers: ResponseHeader[] = [
            { name: 'Set-Cookie', value: 'sid=1; Path=/; HttpOnly' },
            { name: 'Set-Cookie', value: 'carro=7; Path=/; Max-Age=3600' },
        ];
        const { response } = documentOf({ ...EXAMPLE, headers, cookies }) as {
            response: { headers: { name: string; value: string }[] };
        };

        expect(response.headers.slice(2)).toEqual([
            { name: 'Set-Cookie', value: 'sid=1; Domain=x; Path=/; HttpOnly' },
            {
                name: 'Set-Cookie',
                value: 'carro=7; Domain=x; Path=/; Expires=2031-01-01T00:00:00.000Z',
            },
        ]);
    });

    it('writes the request only when the example changes it', () => {
        const document = documentOf({
            ...EXAMPLE,
            request: {
                headers: [{ key: 'a', value: 'b', enabled: true }],
                body: { type: 'text', content: 'hola' },
                description: 'Otra',
            },
        });

        expect(document['description']).toBe('Otra');
        expect(document['request']).toEqual({
            method: 'POST',
            url: 'https://x/a',
            headers: [{ name: 'a', value: 'b' }],
            body: { type: 'text', data: 'hola' },
        });
    });

    it('writes no body for an example sent with a query, nor for one sent with none', () => {
        const query = documentOf({
            ...EXAMPLE,
            request: { body: { type: 'graphql', query: '{a}', variables: '' } },
        });
        const none = documentOf({ ...EXAMPLE, request: { description: 'Otra' } });

        expect(query['request']).not.toHaveProperty('body');
        expect(none['request']).not.toHaveProperty('body');
    });

    it('reads back what it wrote', () => {
        const example: RequestExample<SendableBody> = {
            ...EXAMPLE,
            headers: [{ name: 'x-a', value: '1' }],
            request: { query: [{ key: 'q', value: '1', enabled: true }], description: 'Otra' },
        };
        const { examples: written } = examplesDocumentOf(withExamples(example));
        const { examples } = examplesOf(examplesOfOpenCollection(written).examples, REQUEST);

        expect(examples).toEqual([example]);
    });
});

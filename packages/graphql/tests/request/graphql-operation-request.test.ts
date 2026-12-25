import { describe, expect, it } from 'vitest';

import { graphqlOperationRequest } from '../../src/request/graphql-operation-request.js';
import { GraphqlPayloadError } from '../../src/request/graphql-payload-error.js';

const OVER_HTTP = { subscriptions: false, asWritten: true };
const OVER_A_SOCKET = { subscriptions: true, asWritten: false };

function reasonOf(run: () => unknown): string | undefined {
    try {
        run();
    } catch (error) {
        return error instanceof GraphqlPayloadError ? error.reason : 'other';
    }

    return undefined;
}

describe('graphqlOperationRequest', () => {
    it('hands the query, the variables as an object and the operation to run', () => {
        const request = graphqlOperationRequest(
            { query: 'query A { a } query B { b }', variables: '{"id": 1}', operationName: 'B' },
            OVER_A_SOCKET,
        );

        expect(request).toEqual({
            query: 'query A { a } query B { b }',
            variables: { id: 1 },
            operationName: 'B',
        });
    });

    it('leaves the variables and the name out when there are none to say', () => {
        const request = graphqlOperationRequest({ query: '{ a }', variables: ' ' }, OVER_A_SOCKET);

        expect(request).toEqual({ query: '{ a }', variables: undefined, operationName: undefined });
    });

    /** A socket is where a subscription lives: only the way over HTTP has to refuse it. */
    it('lets a subscription go over a socket and refuses it over HTTP', () => {
        const input = { query: 'subscription S { t }', variables: '' };

        expect(graphqlOperationRequest(input, OVER_A_SOCKET).query).toBe('subscription S { t }');
        expect(reasonOf(() => graphqlOperationRequest(input, OVER_HTTP))).toBe('subscription');
    });

    /** The text reaches the window, the terminal and the report: it names the fact, never an app. */
    it('says over HTTP that a subscription goes over a socket, naming no app', () => {
        expect(() =>
            graphqlOperationRequest({ query: 'subscription S { t }', variables: '' }, OVER_HTTP),
        ).toThrow(
            new GraphqlPayloadError(
                'subscription',
                'Subscriptions are sent over a socket, not over HTTP',
            ),
        );
    });

    /** Over HTTP the server is who says a query is wrong: it answers the error, as Postman lets it. */
    it('lets a query that does not parse go over HTTP as written, with the name it was given', () => {
        const typed = graphqlOperationRequest(
            { query: 'query {', variables: '{', operationName: 'A' },
            OVER_HTTP,
        );
        const unnamed = graphqlOperationRequest({ query: 'query {', variables: '' }, OVER_HTTP);

        expect(typed).toEqual({ query: 'query {', variables: '{', operationName: 'A' });
        expect(unnamed.operationName).toBeUndefined();
    });

    it('lets variables that are not an object go over HTTP as the value they are, or as text', () => {
        const list = graphqlOperationRequest({ query: '{ a }', variables: '[1]' }, OVER_HTTP);
        const broken = graphqlOperationRequest({ query: '{ a }', variables: '{' }, OVER_HTTP);

        expect(list.variables).toEqual([1]);
        expect(broken.variables).toBe('{');
    });

    /** The common servers close the whole line on them, and the operations running on it go too. */
    it('still refuses over a socket a broken query and broken variables', () => {
        const broken = reasonOf(() =>
            graphqlOperationRequest({ query: 'query {', variables: '' }, OVER_A_SOCKET),
        );
        const list = reasonOf(() =>
            graphqlOperationRequest({ query: '{ a }', variables: '[1]' }, OVER_A_SOCKET),
        );
        const text = reasonOf(() =>
            graphqlOperationRequest({ query: '{ a }', variables: '{' }, OVER_A_SOCKET),
        );

        expect(broken).toBe('syntax');
        expect(list).toBe('variables');
        expect(text).toBe('variables');
    });
});

/** What the request says of its variables once it is on the wire. */
function wireVariables(variables: string): string {
    const request = graphqlOperationRequest({ query: '{ a }', variables }, OVER_A_SOCKET);

    return JSON.stringify(request.variables);
}

describe('the variables of a request', () => {
    it.each([
        ['an integer past 2^53', '{"id": 9007199254740993}', '{"id":9007199254740993}'],
        [
            'an id of twenty digits and a decimal with its zero',
            '{"id": 12345678901234567890, "p": 1.10}',
            '{"id":12345678901234567890,"p":1.10}',
        ],
        ['a number past what a double holds', '{"n": [1e400, -0]}', '{"n":[1e400,-0]}'],
        ['a key named __proto__', '{"__proto__": {"a": 1}, "b": 2}', '{"__proto__":{"a":1},"b":2}'],
        [
            'comments and trailing commas',
            '{\n  // the one\n  "id": 9007199254740993, /* and */ "s": "a // b",\n}',
            '{"id":9007199254740993,"s":"a // b"}',
        ],
    ])('keeps %s as written', (_name, written, sent) => {
        expect(wireVariables(written)).toBe(sent);
    });
});

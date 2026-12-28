import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { GraphqlPayloadError } from '@mandor/graphql';
import { createEnvironment } from '@mandor/schema';
import {
    createWorkspace,
    writeActiveEnvironments,
    writeEnvironment,
    writeRepoTree,
} from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resolveWsOperation } from '../../src/socket/resolve-ws-operation.js';

const OPERATION_ID = '8f14e45f-ceea-4b7a-9d1a-1b2c3d4e5f60';

let root: string;

type Start = Parameters<typeof resolveWsOperation>[1];

function place() {
    return { root, repo: 'local', readSecret: () => Promise.resolve('') };
}

function startOf(changes: Partial<Start['block']>, origin: string | null = null): Start {
    return {
        connectionId: 'feed',
        workspaceId: 'payments',
        operationId: OPERATION_ID,
        block: {
            query: 'query Order($id: ID!) { order(id: $id) { id } }',
            variables: '',
            ...changes,
        },
        origin,
        itemPath: null,
    };
}

const LOCAL = { environmentId: 'local', secretsOff: null } as const;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-resolve-ws-operation-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'async' });
    await writeEnvironment(
        root,
        'payments',
        createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [{ name: 'orderId', value: '7', enabled: true, secret: false }],
        }),
    );
    await writeActiveEnvironments(root, { payments: 'local' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('building the operation a GraphQL socket carries', () => {
    it('resolves the variables against the environment of the socket', async () => {
        const operation = await resolveWsOperation(
            place(),
            startOf({ variables: '{ "id": "{{orderId}}" }' }),
            LOCAL,
        );

        expect(operation).toEqual({
            connectionId: 'feed',
            operationId: OPERATION_ID,
            payload: {
                query: 'query Order($id: ID!) { order(id: $id) { id } }',
                variables: { id: '7' },
            },
            origin: undefined,
            resume: false,
        });
    });

    /** The query is GraphQL as written: a `{{` in a string of it is the person's, not a variable. */
    it('keeps the query exactly as written', async () => {
        const query = 'query { echo(text: "{{orderId}}") }';
        const operation = await resolveWsOperation(place(), startOf({ query }), LOCAL);

        expect(operation.payload.query).toBe(query);
    });

    it('names the item the operation came from', async () => {
        const operation = await resolveWsOperation(place(), startOf({}, 'Order watched'), LOCAL);

        expect(operation.origin).toBe('Order watched');
    });

    it('lets a subscription through, since a socket is what it lives on', async () => {
        const operation = await resolveWsOperation(
            place(),
            startOf({ query: 'subscription { count }' }),
            LOCAL,
        );

        expect(operation.payload.query).toBe('subscription { count }');
    });

    /** A write asked for twice is done twice: only what listens comes back with the socket. */
    it.each([
        { query: 'subscription { count }', resume: true },
        { query: 'query { order { id } }', resume: false },
        { query: 'mutation { save }', resume: false },
    ])('resumes $query: $resume', async ({ query, resume }) => {
        const operation = await resolveWsOperation(place(), startOf({ query }), LOCAL);

        expect(operation.resume).toBe(resume);
    });

    it('takes the kind of the operation the document runs, not of the first one', async () => {
        const query = 'subscription Ticks { count } mutation Save { save }';
        const save = await resolveWsOperation(
            place(),
            startOf({ query, operationName: 'Save' }),
            LOCAL,
        );
        const ticks = await resolveWsOperation(
            place(),
            startOf({ query, operationName: 'Ticks' }),
            LOCAL,
        );

        expect(save.resume).toBe(false);
        expect(ticks.resume).toBe(true);
    });

    it('does not resume a document whose operation cannot be told, as the server refuses it', async () => {
        const operation = await resolveWsOperation(
            place(),
            startOf({ query: '{ a } mutation { b }' }),
            LOCAL,
        );

        expect(operation.resume).toBe(false);
    });

    it('picks the named operation of a document that holds several', async () => {
        const query = 'query A { a } query B { b }';
        const operation = await resolveWsOperation(
            place(),
            startOf({ query, operationName: 'B' }),
            LOCAL,
        );

        expect(operation.payload).toEqual({ query, operationName: 'B' });
    });

    it('names the secrets a socket with its secrets off left as written', async () => {
        await writeEnvironment(
            root,
            'payments',
            createEnvironment({
                id: 'local',
                name: 'Local',
                variables: [{ name: 'orderId', value: '', enabled: true, secret: true }],
            }),
        );

        const operation = await resolveWsOperation(
            { ...place(), readSecret: () => Promise.resolve('order-secret') },
            startOf({ variables: '{ "id": "{{orderId}}" }' }),
            { environmentId: 'local', secretsOff: 'destination' },
        );

        expect(operation.payload.variables).toEqual({ id: '{{orderId}}' });
        expect(operation.withheld).toEqual(['orderId']);
    });

    it('refuses a query that does not parse', async () => {
        await expect(
            resolveWsOperation(place(), startOf({ query: 'query {' }), LOCAL),
        ).rejects.toBeInstanceOf(GraphqlPayloadError);
    });

    it('refuses variables that are not a JSON object once filled in', async () => {
        await expect(
            resolveWsOperation(place(), startOf({ variables: '[{{orderId}}]' }), LOCAL),
        ).rejects.toBeInstanceOf(GraphqlPayloadError);
    });
});

import { ROOT_GROUP_ID, leavesOf, success } from '@mandor/ipc';
import {
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    REQUEST_ITEM_KIND,
    type SendableItem,
} from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { changeRequestKind } from '../../../../src/renderer/features/requests/lib/change-request-kind.js';
import { openLooseRequest } from '../../../../src/renderer/features/requests/lib/open-loose-request.js';
import { editRequest } from '../../../../src/renderer/features/requests/lib/pending-request-write.js';
import { saveLooseRequest } from '../../../../src/renderer/features/requests/lib/save-loose-request.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';

/** The words a request saved nowhere is first named after, by kind. */
const WORDS = {
    [GRAPHQL_REQUEST_ITEM_KIND]: 'GraphQL request',
    [GRPC_REQUEST_ITEM_KIND]: 'gRPC request',
    [REQUEST_ITEM_KIND]: 'HTTP request',
};

/** A request saved nowhere, of HTTP, with every part a person writes filled in. */
function looseWritten(): string {
    openLooseRequest(ROOT_GROUP_ID, REQUEST_ITEM_KIND, 'HTTP request', (blank) => ({
        ...blank,
        auth: { token: 'abc', type: 'bearer' },
        body: { content: '{"total":3}', type: 'json' },
        bodySchema: '{"type":"object"}',
        description: 'Lists the orders',
        headers: [{ enabled: true, key: 'X-Shop', value: 'main' }],
        method: 'POST',
        name: 'Orders',
        query: [{ enabled: true, key: 'page', value: '2' }],
        settings: { timeoutMs: 5000 },
        url: 'http://api.test/orders',
    }));

    return leavesOf(shellStore.getState().grid)[0]?.tabs[0]?.resource ?? '';
}

function requestAt(resource: string): SendableItem | undefined {
    return requestsStore.getState().requests[resource];
}

/** What every kind holds: the request without the kind and what says how it sends. */
function sharedOf(request: SendableItem | undefined): Record<string, unknown> {
    const own = new Set(['body', 'bodySchema', 'graphql', 'grpc', 'kind', 'method', 'schema']);

    return Object.fromEntries(Object.entries(request ?? {}).filter(([key]) => !own.has(key)));
}

beforeEach(() => {
    vi.restoreAllMocks();
    requestsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
});

afterEach(() => {
    requestsStore.getState().reset();
    shellStore.getState().reset();
});

describe('changing the kind of a request saved nowhere (change-request-kind)', () => {
    /** Opening files the section drawn, so without this GraphQL would come up on Params. */
    it('goes from the first section of a kind to the first of the other, and back', () => {
        const resource = looseWritten();

        shellStore.getState().setSection(resource, 'params');
        changeRequestKind(resource, GRAPHQL_REQUEST_ITEM_KIND, WORDS);

        expect(shellStore.getState().sections[resource]).toBe('query');

        changeRequestKind(resource, REQUEST_ITEM_KIND, WORDS);

        expect(shellStore.getState().sections[resource]).toBe('params');
    });

    it('stays on the section the person went to', () => {
        const resource = looseWritten();

        shellStore.getState().setSection(resource, 'auth');
        changeRequestKind(resource, GRAPHQL_REQUEST_ITEM_KIND, WORDS);

        expect(shellStore.getState().sections[resource]).toBe('auth');
    });

    it('keeps all the person wrote but how it sends, which starts blank in the new kind', () => {
        const resource = looseWritten();
        const before = requestAt(resource);

        changeRequestKind(resource, GRAPHQL_REQUEST_ITEM_KIND, WORDS);

        const after = requestAt(resource);

        expect(after?.kind).toBe(GRAPHQL_REQUEST_ITEM_KIND);
        expect(sharedOf(after)).toEqual(sharedOf(before));
        expect(after).toMatchObject({ graphql: { query: '', variables: '' } });
        expect(after).not.toHaveProperty('method');
        expect(after).not.toHaveProperty('body');
    });

    it('gives back what each kind held when it returns to it', () => {
        const resource = looseWritten();
        const http = requestAt(resource);

        changeRequestKind(resource, GRAPHQL_REQUEST_ITEM_KIND, WORDS);

        const blankGraphql = requestAt(resource);

        if (blankGraphql?.kind !== GRAPHQL_REQUEST_ITEM_KIND) {
            throw new Error('the request did not become GraphQL');
        }

        const graphql = { ...blankGraphql, graphql: { query: '{ orders { id } }', variables: '' } };

        editRequest(resource, graphql);
        changeRequestKind(resource, REQUEST_ITEM_KIND, WORDS);

        expect(requestAt(resource)).toEqual(http);

        changeRequestKind(resource, GRAPHQL_REQUEST_ITEM_KIND, WORDS);

        expect(requestAt(resource)).toEqual(graphql);
    });

    /** What was taken off stays off: a credential that came back would leave with the send. */
    it('brings back nothing shared that was taken off while it spoke the other kind', () => {
        const resource = looseWritten();

        changeRequestKind(resource, GRAPHQL_REQUEST_ITEM_KIND, WORDS);

        const graphql = requestAt(resource);

        if (graphql === undefined) {
            throw new Error('the request is gone');
        }

        const bare = { ...graphql };

        delete bare.auth;
        delete bare.description;
        editRequest(resource, bare);
        changeRequestKind(resource, REQUEST_ITEM_KIND, WORDS);

        expect(requestAt(resource)).not.toHaveProperty('auth');
        expect(requestAt(resource)).not.toHaveProperty('description');
        expect(requestAt(resource)).toMatchObject({ method: 'POST', body: { type: 'json' } });
    });

    /** Volver no es cambiar: a blank one taken to GraphQL and back has nothing to save. */
    it('lets go of the draft when the change lands back on what the request started as', () => {
        openLooseRequest(ROOT_GROUP_ID, REQUEST_ITEM_KIND, 'HTTP request');

        const resource = leavesOf(shellStore.getState().grid)[0]?.tabs[0]?.resource ?? '';

        changeRequestKind(resource, GRAPHQL_REQUEST_ITEM_KIND, WORDS);

        expect(requestsStore.getState().pendings[resource]).toBeDefined();

        changeRequestKind(resource, REQUEST_ITEM_KIND, WORDS);

        expect(requestsStore.getState().pendings[resource]).toBeUndefined();
    });

    it('renames a request still wearing the word of its kind after the kind it turns into', () => {
        openLooseRequest(
            ROOT_GROUP_ID,
            GRAPHQL_REQUEST_ITEM_KIND,
            WORDS[GRAPHQL_REQUEST_ITEM_KIND],
        );
        openLooseRequest(
            ROOT_GROUP_ID,
            GRAPHQL_REQUEST_ITEM_KIND,
            WORDS[GRAPHQL_REQUEST_ITEM_KIND],
        );

        const [first = '', second = ''] = (leavesOf(shellStore.getState().grid)[0]?.tabs ?? []).map(
            (tab) => tab.resource,
        );

        changeRequestKind(first, REQUEST_ITEM_KIND, WORDS);
        changeRequestKind(second, REQUEST_ITEM_KIND, WORDS);

        expect(requestAt(first)?.name).toBe('HTTP request');
        expect(requestAt(second)?.name).toBe('HTTP request 2');
    });

    it('keeps the name the person gave it, whatever the kind', () => {
        const resource = looseWritten();

        changeRequestKind(resource, GRAPHQL_REQUEST_ITEM_KIND, WORDS);

        expect(requestAt(resource)?.name).toBe('Orders');
    });

    it('leaves the request alone when it already is of the kind asked', () => {
        const resource = looseWritten();
        const before = requestAt(resource);

        changeRequestKind(resource, REQUEST_ITEM_KIND, WORDS);

        expect(requestAt(resource)).toBe(before);
    });

    it('lets go of what it set aside with the request', () => {
        const resource = looseWritten();

        changeRequestKind(resource, GRAPHQL_REQUEST_ITEM_KIND, WORDS);
        requestsStore.getState().forget(resource);

        expect(requestsStore.getState().asides[resource]).toBeUndefined();
    });

    /** What was set aside lives in the window: the file gets only the kind on screen. */
    it('saves only the kind on screen, never what it set aside', async () => {
        const resource = looseWritten();

        vi.spyOn(window.mandor.collections, 'tree').mockResolvedValue(success([]));

        const create = vi
            .spyOn(window.mandor.collections, 'create')
            .mockResolvedValue(success('pedidos/listar'));
        const writeItem = vi
            .spyOn(window.mandor.collections, 'writeItem')
            .mockResolvedValue(success({}));

        changeRequestKind(resource, GRAPHQL_REQUEST_ITEM_KIND, WORDS);
        await saveLooseRequest({ name: 'Listar', parent: 'pedidos', resource });

        const fields = writeItem.mock.calls[0]?.[0].fields;

        expect(create.mock.calls[0]?.[0].itemKind).toBe(GRAPHQL_REQUEST_ITEM_KIND);
        expect(fields).toMatchObject({
            kind: GRAPHQL_REQUEST_ITEM_KIND,
            url: 'http://api.test/orders',
        });
        expect(fields).not.toHaveProperty('method');
        expect(fields).not.toHaveProperty('body');
        expect(fields).not.toHaveProperty('bodySchema');
    });
});

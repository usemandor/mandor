import { exampleResource, itemResource } from '@mandor/collections';
import { REQUEST_ITEM_KIND, type RequestExample, type SendableOf } from '@mandor/schema';
import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { loadSchemaChecker } from '@mandor/validate';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAnswerSchema } from '../../../../src/renderer/features/requests/hooks/useAnswerSchema.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import type { SendEntry } from '../../../../src/renderer/features/requests/responses.slice.js';
import { AppProviders } from '../../support/app-providers.js';
import { httpResponseWith, STORED_BODY, textBody } from '../../support/http-response.js';

const ITEM = itemResource('Local', 'local', 'pedidos');
const LIST: RequestExample = {
    body: '[]',
    contentType: 'application/json',
    name: 'Lista',
    schema: '{"type":"array"}',
    status: '200',
};
const PAGED: RequestExample = {
    ...LIST,
    name: 'Paginado',
    request: { query: [{ enabled: true, key: 'paginate', value: 'true' }] },
    schema: '{"type":"object","properties":{"items":{"type":"array"}}}',
};
const MISSING: RequestExample = { ...LIST, name: 'Nada', schema: '{}', status: '404' };
const REQUEST: SendableOf<'request'> = {
    kind: REQUEST_ITEM_KIND,
    body: { type: 'none' },
    examples: [LIST, PAGED, MISSING],
    headers: [],
    method: 'GET',
    name: 'pedidos',
    pathParams: [],
    query: [],
    settings: { followRedirects: true, maxRedirects: 5, timeoutMs: 30000, validateTls: true },
    url: '',
};
/**
 * A recursive reference to itself is not seen before the checker runs out of stack, and each level
 * under it is stack the checker spends without a slow turn of the loop.
 */
const UNAPPLIABLE: SendableOf<'request'> = {
    ...REQUEST,
    examples: [
        {
            ...LIST,
            schema: `{"$schema":"https://json-schema.org/draft/2019-09/schema","allOf":[${'{"allOf":['.repeat(20)}{"$recursiveRef":"#"}${']}'.repeat(20)}]}`,
        },
    ],
};
const PAGED_RESOURCE = exampleResource('Local', 'local', 'pedidos', 'Paginado');

function done(body: string, paginate: boolean, status = 200): SendEntry {
    return {
        query: paginate ? [{ enabled: true, key: 'paginate', value: 'true' }] : [],
        response: httpResponseWith({ body: textBody(body), status }),
        state: 'done',
    };
}

function answer(entry: SendEntry, request = REQUEST) {
    return renderHook(() => useAnswerSchema(ITEM, request, entry), {
        wrapper: ({ children }: PropsWithChildren) => <AppProviders>{children}</AppProviders>,
    }).result;
}

describe('the schema an answer answers to (useAnswerSchema)', () => {
    beforeEach(() => {
        requestsStore.getState().reset();
        requestsStore.getState().beginRead(ITEM);
        requestsStore.getState().finishRead(ITEM, REQUEST);
        shellStore.getState().reset();
        shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
        shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
    });

    afterEach(() => {
        // The hook goes first: resetting a store under a mounted hook is an update outside act.
        cleanup();
        requestsStore.getState().reset();
    });

    it('reads the schema of the example whose params were sent, among those of the status', () => {
        const result = answer(done('{"items":[]}', true));

        expect(result.current).toMatchObject({
            chosen: 'Paginado',
            examples: [
                { key: 'Paginado', name: 'Paginado' },
                { key: 'Lista', name: 'Lista' },
            ],
            issues: [],
            modelKey: `${PAGED_RESOURCE}#schema`,
            text: PAGED.schema,
        });
    });

    it('reads the example the answer keeps among those only their order tells apart', async () => {
        await loadSchemaChecker();

        const asA = { ...LIST, name: 'A', schema: '{"type":"object","required":["a"]}' };
        const asB = { ...LIST, name: 'B', schema: '{"type":"object","required":["b"]}' };
        const request = { ...REQUEST, examples: [asA, asB] };
        const result = answer(done('{"b":1}', false), request);

        expect(result.current).toMatchObject({ chosen: 'B', issues: [] });

        act(() => {
            result.current?.onChoose('A');
        });

        expect(result.current).toMatchObject({ chosen: 'A' });
        expect(result.current?.issues).toHaveLength(1);
    });

    it('keeps the editor on the example whose schema is being typed', async () => {
        await loadSchemaChecker();

        const asA = { ...LIST, name: 'A', schema: '{"type":"object","required":["a"]}' };
        const asB = { ...LIST, name: 'B', schema: '{"type":"object","required":["b"]}' };
        const request = { ...REQUEST, examples: [asA, asB] };

        requestsStore.getState().beginRead(ITEM);
        requestsStore.getState().finishRead(ITEM, request);
        const result = answer(done('{"b":1}', false), request);

        act(() => {
            result.current?.onChange('{"type":"array"}');
        });

        expect(result.current).toMatchObject({ chosen: 'B', text: '{"type":"array"}' });
    });

    it('sets the answer against the schema read, and against the one chosen instead', () => {
        const result = answer(done('[]', true));

        expect(result.current?.issues).toHaveLength(1);

        act(() => {
            result.current?.onChoose('Lista');
        });

        expect(result.current).toMatchObject({ chosen: 'Lista', issues: [], text: LIST.schema });
    });

    it('writes what is typed, and what is generated, as the draft of the example read', () => {
        const result = answer(done('{"items":[1]}', true));

        act(() => {
            result.current?.onChange('{"type":"object"}');
        });

        expect(requestsStore.getState().exampleDrafts[PAGED_RESOURCE]?.example.schema).toBe(
            '{"type":"object"}',
        );
        expect(result.current?.text).toBe('{"type":"object"}');

        act(() => {
            result.current?.onGenerate();
        });

        expect(
            JSON.parse(
                requestsStore.getState().exampleDrafts[PAGED_RESOURCE]?.example.schema ?? 'null',
            ),
        ).toMatchObject({ properties: { items: { type: 'array' } } });
    });

    it('has no schema to write from an answer that is not JSON, and says why', () => {
        const result = answer(done('plain', false));

        expect(result.current?.generateOff).toBe('The body has errors');

        act(() => {
            result.current?.onGenerate();
        });

        expect(requestsStore.getState().exampleDrafts).toEqual({});
    });

    it('says a body that went to disk was not checked', () => {
        const response = httpResponseWith({ body: STORED_BODY, status: 200 });
        const result = answer({ query: [], response, state: 'done' });

        expect(result.current).toMatchObject({ issues: [], unread: true });
    });

    it('sets no rule against a body that did not arrive whole, and says it', async () => {
        await loadSchemaChecker();

        const response = httpResponseWith({ body: textBody('{}'), incomplete: true });
        const result = answer({ error: 'request-closed', response, state: 'failed' });

        expect(result.current).toMatchObject({ incomplete: true, issues: [] });
    });

    it('says a schema that could not be applied left the body unchecked', async () => {
        await loadSchemaChecker();

        const response = httpResponseWith({ body: textBody('{}'), status: 200 });
        const result = answer({ query: [], response, state: 'done' }, UNAPPLIABLE);

        expect(result.current).toMatchObject({ issues: [], unapplied: true });
    });

    it('proves nothing of the answer when there is no model of a name it calls', async () => {
        vi.spyOn(bridge.model, 'schemas').mockResolvedValue(success([]));

        const calling = { ...REQUEST, examples: [{ ...LIST, schema: '{"$ref": "Pedido"}' }] };
        const result = answer(done('[]', false), calling);

        expect(result.current?.unproven).toBe(true);

        await waitFor(() => {
            expect(bridge.model.schemas).toHaveBeenCalledOnce();
        });

        expect(result.current).toMatchObject({ issues: [], unproven: true });
        vi.restoreAllMocks();
    });

    it('has no schema before the answer came, nor for a status no example has', () => {
        expect(answer({ state: 'idle' }).current).toBeUndefined();
        expect(answer(done('{}', false, 500)).current).toBeUndefined();
    });
});

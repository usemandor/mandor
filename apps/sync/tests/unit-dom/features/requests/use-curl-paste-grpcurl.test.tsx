import { itemResource } from '@mandor/collections';
import { success } from '@mandor/ipc';
import { createSendableItem, type CommandParse, type SendableItem } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { useCurlPaste } from '../../../../src/renderer/features/requests/hooks/useCurlPaste.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { AppProviders } from '../../support/app-providers.js';
import { httpItem } from '../../support/http-item.js';

const RESOURCE = itemResource('Local', 'local', 'saludar');
const PREVIOUS = { ...httpItem({ name: 'Orders' }), url: 'http://old' };
const GRPCURL = 'grpcurl -plaintext -d {} localhost:50051 a.B/C';
const EMPTY = { head: '', tail: '' };

const GRPC: CommandParse = {
    kind: 'grpc',
    request: {
        url: 'localhost:50051',
        headers: [],
        settings: {},
        grpc: { method: 'a.B/C', message: '{}' },
    },
    notices: [],
};

function pasteHook() {
    const { result } = renderHook(() => useCurlPaste(RESOURCE), { wrapper: AppProviders });

    return result.current;
}

function current() {
    return requestsStore.getState().requests[RESOURCE];
}

function grpcRequest(): SendableItem {
    const blank = createSendableItem({ kind: 'grpc', name: 'Greet' });

    return { ...blank, grpc: { method: '', message: '', definition: 'greeter' } } as SendableItem;
}

/** The requests of the window that were not there before the paste. */
function openedRequests(): SendableItem[] {
    return Object.entries(requestsStore.getState().requests).flatMap(([resource, request]) =>
        resource === RESOURCE ? [] : [request],
    );
}

beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(syncBridge.codegen, 'fromCurl').mockResolvedValue(success(GRPC));
    requestsStore.getState().reset();
    requestsStore.getState().setRequest(RESOURCE, PREVIOUS);
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
});

afterEach(() => {
    cleanup();
    requestsStore.getState().reset();
    shellStore.getState().reset();
});

describe('pasting a grpcurl command into the url (useCurlPaste)', () => {
    it('opens it as a request of its own from one of HTTP, which stays as it was', async () => {
        expect(pasteHook().paste(GRPCURL, EMPTY)).toBe(true);
        await waitFor(() => {
            expect(openedRequests()).toMatchObject([
                { kind: 'grpc', url: 'localhost:50051', grpc: { method: 'a.B/C' } },
            ]);
        });

        expect(current()).toEqual(PREVIOUS);
    });

    it('fills a gRPC request in place, keeping its definition, and steps back', async () => {
        const before = grpcRequest();

        requestsStore.getState().setRequest(RESOURCE, before);

        const curl = pasteHook();

        expect(curl.paste(GRPCURL, EMPTY)).toBe(true);
        await waitFor(() => {
            expect(current()).toMatchObject({ url: 'localhost:50051' });
        });

        expect(current()).toMatchObject({
            grpc: { method: 'a.B/C', message: '{}', definition: 'greeter' },
        });
        expect(curl.undo()).toBe(true);
        expect(current()).toEqual(before);
    });

    it('leaves a curl to a gRPC request, which takes it as text', () => {
        requestsStore.getState().setRequest(RESOURCE, grpcRequest());

        expect(pasteHook().paste('curl http://api.test', EMPTY)).toBe(false);
        expect(syncBridge.codegen.fromCurl).not.toHaveBeenCalled();
    });
});

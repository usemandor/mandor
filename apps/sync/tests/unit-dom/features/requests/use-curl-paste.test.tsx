import { itemResource } from '@mandor/collections';
import { failure, success } from '@mandor/ipc';
import { createSendableItem, type CurlParse } from '@mandor/schema';
import { consoleStore } from '@mandor/shell';
import { applyEditStep } from '@mandor/ui';
import { tabOfTest } from '@mandor/ui/testing/view-memory';
import {
    act,
    cleanup,
    fireEvent,
    render,
    renderHook,
    screen,
    waitFor,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from 'zustand';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { RequestBar } from '../../../../src/renderer/features/requests/components/bar/RequestBar.js';
import { useCurlPaste } from '../../../../src/renderer/features/requests/hooks/useCurlPaste.js';
import { composeUrlOf } from '../../../../src/renderer/features/requests/lib/url-query.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { AppProviders } from '../../support/app-providers.js';
import { httpItem } from '../../support/http-item.js';

const RESOURCE = itemResource('Local', 'local', 'crear-pedido');
const PREVIOUS = { ...httpItem({ name: 'Orders' }), url: 'http://old' };
const CURL = 'curl -X POST http://api.test/orders';
const EMPTY = { head: '', tail: '' };

const PARSED: CurlParse = {
    kind: 'parsed',
    request: {
        method: 'POST',
        url: 'http://api.test/orders',
        query: [],
        headers: [],
        body: { type: 'json', content: '{}' },
        settings: {},
    },
    notices: [],
};

const notify = vi.fn();

function Providers({ children }: { children: ReactNode }) {
    return <AppProviders onNotify={notify}>{children}</AppProviders>;
}

function pasteHook() {
    const { result } = renderHook(() => useCurlPaste(RESOURCE), { wrapper: Providers });

    return result.current;
}

function current() {
    return requestsStore.getState().requests[RESOURCE];
}

function answers(parse: CurlParse) {
    return vi.spyOn(syncBridge.codegen, 'fromCurl').mockResolvedValue(success(parse));
}

async function filled(url = 'http://api.test/orders'): Promise<void> {
    await waitFor(() => {
        expect(current()).toMatchObject({ url });
    });
}

beforeEach(() => {
    vi.restoreAllMocks();
    notify.mockReset();
    consoleStore.getState().clear();
    requestsStore.getState().reset();
    requestsStore.getState().setRequest(RESOURCE, PREVIOUS);
});

afterEach(cleanup);

describe('pasting a curl command into the url (useCurlPaste)', () => {
    it('leaves any other text to the field and asks nothing', () => {
        const fromCurl = vi.spyOn(syncBridge.codegen, 'fromCurl');

        expect(pasteHook().paste('https://example.test', EMPTY)).toBe(false);
        expect(fromCurl).not.toHaveBeenCalled();
    });

    it('leaves the paste to a GraphQL request, which takes it as text', () => {
        const fromCurl = vi.spyOn(syncBridge.codegen, 'fromCurl');

        requestsStore
            .getState()
            .setRequest(RESOURCE, createSendableItem({ kind: 'graphql', name: 'Query' }));

        expect(pasteHook().paste(CURL, EMPTY)).toBe(false);
        expect(fromCurl).not.toHaveBeenCalled();
    });

    it('takes the paste and fills the request without a word', async () => {
        const fromCurl = answers(PARSED);

        expect(pasteHook().paste(CURL, EMPTY)).toBe(true);
        await filled();

        expect(fromCurl).toHaveBeenCalledWith({ text: CURL });
        expect(current()).toMatchObject({ name: 'Orders', method: 'POST' });
        expect(notify).not.toHaveBeenCalled();
        expect(consoleStore.getState().entries).toEqual([]);
    });

    it('writes what did not come in to the console, under the name of the request', async () => {
        answers({ ...PARSED, notices: [{ code: 'dataFile', subject: 'a.json' }] });
        pasteHook().paste(CURL, EMPTY);
        await filled();

        expect(consoleStore.getState().entries).toMatchObject([
            {
                level: 'warn',
                source: 'Orders',
                text: 'The body file a.json cannot be read from here; it is left out.',
            },
        ]);
        expect(consoleStore.getState().open).toBe(false);
        expect(notify).not.toHaveBeenCalled();
    });

    it('gives back the whole request with a step back, once', async () => {
        answers(PARSED);

        const curl = pasteHook();

        curl.paste(CURL, EMPTY);
        await filled();

        expect(curl.undo()).toBe(true);
        expect(current()).toEqual(PREVIOUS);
        expect(requestsStore.getState().pendings[RESOURCE]).toBeUndefined();
        expect(curl.undo()).toBe(false);
    });

    it('leaves the step back to the field once anything else was changed', async () => {
        answers(PARSED);

        const curl = pasteHook();

        curl.paste(CURL, EMPTY);
        await filled();
        requestsStore.getState().setRequest(RESOURCE, { ...PREVIOUS, method: 'DELETE' });

        expect(curl.undo()).toBe(false);
        expect(current()).toMatchObject({ method: 'DELETE' });
    });

    it.each([
        [
            'a command that cannot be read',
            () =>
                Promise.resolve(
                    success<CurlParse>({
                        kind: 'invalid',
                        reason: 'missingArgument',
                        subject: '-H',
                    }),
                ),
        ],
        ['a command main refused', () => Promise.resolve(failure('unknown', 'x'))],
    ])('writes %s into the url as text, and a step back undoes it', async (_name, answer) => {
        vi.spyOn(syncBridge.codegen, 'fromCurl').mockImplementation(answer);

        const curl = pasteHook();

        curl.paste('curl \\\n  -H', { head: 'http://', tail: '/old' });
        await filled('http://curl \\ -H/old');

        expect(notify).not.toHaveBeenCalled();
        expect(curl.undo()).toBe(true);
        expect(current()).toEqual(PREVIOUS);
    });

    it('changes nothing when the request was closed while main was reading', async () => {
        const fromCurl = vi.spyOn(syncBridge.codegen, 'fromCurl').mockImplementation(() => {
            requestsStore.getState().reset();

            return Promise.resolve(success(PARSED));
        });

        pasteHook().paste(CURL, EMPTY);

        await waitFor(() => {
            expect(fromCurl).toHaveBeenCalledTimes(1);
        });
        await Promise.resolve();

        expect(current()).toBeUndefined();
    });
});

/** The bar of the request over the store, wired to the paste the way the panel wires it. */
function Bar() {
    const curl = useCurlPaste(RESOURCE);
    const request = useStore(requestsStore, (state) => state.requests[RESOURCE]);

    return (
        <RequestBar
            environment={undefined}
            onCancel={() => undefined}
            onPasteText={curl.paste}
            onSend={() => undefined}
            onUndo={curl.undo}
            onUrl={() => undefined}
            onVariablesChange={() => undefined}
            resource={RESOURCE}
            sending={false}
            url={composeUrlOf(request?.url ?? '', request?.query ?? [])}
        />
    );
}

describe('a step back in the url after a curl', () => {
    it.each([
        [
            'Ctrl+Z',
            (field: HTMLElement) => {
                fireEvent.keyDown(field, { key: 'z', ctrlKey: true });
            },
        ],
        [
            'the Edit menu',
            () => {
                applyEditStep('undo');
            },
        ],
    ])('returns the request and shows its address with %s', async (_name, stepBack) => {
        answers(PARSED);
        render(<Bar />, { wrapper: Providers });

        const field = screen.getByRole('textbox', { name: 'URL' });

        act(() => {
            field.focus();
        });
        fireEvent.paste(field, { clipboardData: { getData: () => CURL } });

        await waitFor(() => {
            expect(field.textContent).toBe('http://api.test/orders');
        });

        act(() => {
            stepBack(field);
        });

        expect(current()).toEqual(PREVIOUS);
        expect(field.textContent).toBe('http://old');
    });
});

describe('a paste made before another tab covered the request', () => {
    it('can still be taken back on return', async () => {
        const tab = tabOfTest();
        const open = () =>
            renderHook(() => useCurlPaste(RESOURCE), {
                wrapper: ({ children }) => (
                    <Providers>
                        <tab.Tab>{children}</tab.Tab>
                    </Providers>
                ),
            });

        answers(PARSED);

        const first = open();

        act(() => {
            first.result.current.paste(CURL, EMPTY);
        });
        await filled();
        tab.away(first.unmount);

        const { result } = open();

        act(() => {
            expect(result.current.undo()).toBe(true);
        });
        expect(current()).toEqual(PREVIOUS);
    });
});

import { failure, leavesOf, success } from '@mandor/ipc';
import type { CommandParse, CurlNotice, CurlParse } from '@mandor/schema';
import { consoleStore, shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SyncImportAction } from '../../../../src/renderer/app/SyncImportAction.js';
import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { AppProviders } from '../../support/app-providers.js';

const CURL = 'curl -X POST http://api.test/orders';
const LINES = "curl -X POST 'http://api.test/orders' \\\n  -H 'Accept: */*' \\\n  -d '{}'";

const PARSED: CurlParse = {
    kind: 'parsed',
    notices: [],
    request: {
        body: { content: '{}', type: 'json' },
        headers: [],
        method: 'POST',
        query: [],
        settings: {},
        url: 'http://api.test/orders',
    },
};

const GRPCURL = 'grpcurl -plaintext -d {} localhost:50051 a.B/C';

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

const notify = vi.fn();

function openTabs() {
    return leavesOf(shellStore.getState().grid).flatMap((leaf) => leaf.tabs);
}

function openRequest() {
    return requestsStore.getState().requests[openTabs()[0]?.resource ?? ''];
}

function importDialog() {
    return screen.queryByRole('dialog', { name: 'Import' });
}

/** The import open, and the field a curl command goes into. */
async function openImport(): Promise<HTMLElement> {
    render(<SyncImportAction />, {
        wrapper: ({ children }) => <AppProviders onNotify={notify}>{children}</AppProviders>,
    });
    // The dialog asks main for its documents as it opens: the answer lands inside the act.
    await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Import a document' }));
        await Promise.resolve();
    });

    return screen.getByRole('textbox', { name: 'Paste a curl or grpcurl command' });
}

function paste(field: HTMLElement, text: string): void {
    fireEvent.paste(field, { clipboardData: { getData: () => text } });
}

function type(field: HTMLElement, text: string): void {
    field.textContent = text;
    fireEvent.input(field);
}

function answers(parse: CommandParse) {
    return vi.spyOn(syncBridge.codegen, 'fromCurl').mockResolvedValue(success(parse));
}

async function opened(): Promise<void> {
    await waitFor(() => {
        expect(openTabs().map((tab) => tab.kind)).toEqual(['loose-request']);
    });
}

beforeEach(() => {
    vi.restoreAllMocks();
    notify.mockReset();
    consoleStore.getState().clear();
    requestsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
});

afterEach(() => {
    cleanup();
    requestsStore.getState().reset();
    shellStore.getState().reset();
});

describe('a curl command brought in by the import (CurlImportField)', () => {
    it('stands first in the import, with the focus', async () => {
        const field = await openImport();

        expect(document.activeElement).toBe(field);
        expect(field.dataset['placeholder']).toBe('Paste a curl or grpcurl command');
    });

    it('opens the request as it is pasted, closes the import and says nothing', async () => {
        const fromCurl = answers(PARSED);

        paste(await openImport(), CURL);
        await opened();

        expect(fromCurl).toHaveBeenCalledWith({ text: CURL });
        expect(openRequest()).toMatchObject({
            method: 'POST',
            name: 'HTTP request',
            url: 'http://api.test/orders',
        });
        expect(requestsStore.getState().pendings[openTabs()[0]?.resource ?? '']).toBeDefined();
        expect(importDialog()).toBeNull();
        expect(notify).not.toHaveBeenCalled();
        expect(consoleStore.getState().entries).toEqual([]);
    });

    it('opens a grpcurl as a gRPC request', async () => {
        answers(GRPC);

        paste(await openImport(), GRPCURL);
        await opened();

        expect(openRequest()).toMatchObject({
            kind: 'grpc',
            name: 'gRPC request',
            url: 'localhost:50051',
            grpc: { method: 'a.B/C', message: '{}' },
        });
    });

    it('takes a command of several lines whole', async () => {
        const fromCurl = answers(PARSED);

        paste(await openImport(), LINES);
        await opened();

        expect(fromCurl).toHaveBeenCalledWith({ text: LINES });
    });

    it('opens a command typed by hand with Enter, and only once for two', async () => {
        const fromCurl = answers(PARSED);
        const field = await openImport();

        type(field, CURL);

        expect(openTabs()).toEqual([]);

        fireEvent.keyDown(field, { key: 'Enter' });
        fireEvent.keyDown(field, { key: 'Enter' });
        await opened();

        expect(fromCurl).toHaveBeenLastCalledWith({ text: CURL });
        expect(importDialog()).toBeNull();
    });

    it('keeps a text that is not a curl command, says why until it is edited', async () => {
        const fromCurl = vi.spyOn(syncBridge.codegen, 'fromCurl');
        const field = await openImport();

        paste(field, 'https://example.test');

        expect(screen.getByRole('status').textContent).toBe(
            'The pasted text is not a curl or grpcurl command.',
        );
        expect(field.textContent).toBe('https://example.test');
        expect(fromCurl).not.toHaveBeenCalled();
        expect(importDialog()).not.toBeNull();

        fireEvent.blur(field);

        expect(screen.getByRole('status')).toBeDefined();

        type(field, 'https://example.tes');

        expect(screen.queryByRole('status')).toBeNull();
        expect(notify).not.toHaveBeenCalled();
    });

    it('asks nothing of Enter on an empty field', async () => {
        const field = await openImport();

        fireEvent.keyDown(field, { key: 'Enter' });

        expect(screen.queryByRole('status')).toBeNull();
    });

    it.each([
        [
            'a command main cannot read',
            () =>
                Promise.resolve(
                    success<CurlParse>({
                        kind: 'invalid',
                        reason: 'missingArgument',
                        subject: '-H',
                    }),
                ),
            'The option -H needs a value.',
        ],
        [
            'a refusal of main',
            () => Promise.resolve(failure('unknown', 'main fell over')),
            'Mandor could not complete the operation.',
        ],
        [
            'an answer out of contract',
            () => Promise.reject(new Error('no')),
            'Mandor could not complete the operation.',
        ],
    ])('keeps the text of %s, with the reason under it', async (_name, answer, reason) => {
        vi.spyOn(syncBridge.codegen, 'fromCurl').mockImplementation(answer);

        const field = await openImport();

        paste(field, CURL);

        await waitFor(() => {
            expect(screen.getByRole('status').textContent).toBe(reason);
        });

        expect(field.textContent).toBe(CURL);
        expect(openTabs()).toEqual([]);
        expect(importDialog()).not.toBeNull();
        expect(notify).not.toHaveBeenCalled();
    });

    it('writes what the request does not keep to the console, which stays closed', async () => {
        const notices: CurlNotice[] = [
            { code: 'dataFile', subject: 'a.json' },
            { code: 'unsupportedOption', subject: '--proxy' },
        ];

        answers({ ...PARSED, notices });
        paste(await openImport(), CURL);
        await opened();

        expect(consoleStore.getState().entries).toMatchObject([
            {
                level: 'warn',
                source: 'HTTP request',
                text:
                    'The body file a.json cannot be read from here; it is left out.\n' +
                    'The option --proxy has no equivalent in Mandor and is ignored.',
            },
        ]);
        expect(consoleStore.getState().open).toBe(false);
        expect(notify).not.toHaveBeenCalled();
    });

    it('opens nothing for a command whose import was closed while it was read', async () => {
        const gate = Promise.withResolvers<ReturnType<typeof success<CurlParse>>>();

        vi.spyOn(syncBridge.codegen, 'fromCurl').mockReturnValue(gate.promise);
        paste(await openImport(), CURL);
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        gate.resolve(success(PARSED));
        await gate.promise;

        expect(importDialog()).toBeNull();
        expect(openTabs()).toEqual([]);
    });
});

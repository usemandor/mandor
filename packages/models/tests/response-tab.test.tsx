// What the tab of a shared response reads and writes, and what is said when a request changes one.
// Reaches `ResponseReadingSide`, `useResponseAnswer`, `useResponseStatus`, `useResponseUses`, `useUsesOnDisk`,
// `useSharedResponses`, `useSharedNotice`, `note-shared`, `write-shared-response`,
// `settle-response`, `load-response`, `pending-response-write`, `response-answer` and
// `response-tab-traits`.

import { failure, success } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { bridge, TabBody, TabKind, tabKindOf, useTab } from '@mandor/shell';
import { DrawnTabPart, translatorIn } from '@mandor/shell/testing/tab-kind';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    ComponentsSection,
    noteShared,
    ResponseReadingSide,
    responseTabTraits,
    settleResponse,
    useResponseAnswer,
    useResponseStatus,
    useSharedResponses,
    WorkspaceModels,
    writeSharedResponse,
} from '../src/index.js';
import { modelsStore } from '../src/models-store.js';
import { AppProviders } from './support/app-providers.js';
import {
    folderNode,
    openWorkspace,
    responseNode,
    responseResourceOf,
} from './support/model-tree.js';

const DENIED = responseResourceOf('Denied');

const COLLECTION: CollectionNode = {
    children: [
        {
            itemKind: 'request',
            kind: 'item',
            name: 'create',
            path: 'shop/create.yaml',
            tags: [],
        },
    ],
    kind: 'collection',
    name: 'shop',
    path: 'shop',
};

const onOpenItem = vi.fn();

/** A tab body the way an app draws one, with only what this package gives it. */
function Body() {
    const { resource } = useTab();
    const status = useResponseStatus(resource);
    const { answer, write } = useResponseAnswer(resource);

    if (answer === undefined) {
        return null;
    }

    return (
        <>
            <output aria-label="status">{status}</output>
            <button
                onClick={() => {
                    write({ ...answer, status: '403', body: 'typed' });
                }}
                type="button"
            >
                {answer.body}
            </button>
            <ResponseReadingSide
                onOpenFolder={() => undefined}
                onOpenItem={onOpenItem}
                unwrittenMarks={{}}
            />
        </>
    );
}

function Names() {
    return <output aria-label="shared">{useSharedResponses().map((each) => each.name)}</output>;
}

async function renderTab(): Promise<void> {
    render(
        <>
            <WorkspaceModels />
            <ComponentsSection order={25} statusTone={(status) => status} />
            <TabKind closable icon="response" id="response" {...responseTabTraits}>
                <TabBody>
                    <Body />
                </TabBody>
            </TabKind>
            <DrawnTabPart kind="response" part="body" resource={DENIED} tabId="t1" />
            <Names />
        </>,
        { wrapper: AppProviders },
    );
    await act(() => Promise.resolve());
}

beforeEach(() => {
    openWorkspace([folderNode('e', 'Errors', [responseNode('Denied', '401', 'e')])]);
    onOpenItem.mockClear();
    vi.spyOn(bridge.response, 'read').mockResolvedValue(
        success({
            name: 'Denied',
            folder: 'e',
            status: '401',
            contentType: 'text/plain',
            body: 'no',
        }),
    );
    vi.spyOn(bridge.collections, 'tree').mockResolvedValue(success([COLLECTION]));
    vi.spyOn(bridge.response, 'uses').mockResolvedValue(
        success([
            {
                name: 'create',
                entity: { area: 'collections', workspaceId: 'events', path: 'shop/create.yaml' },
                at: ['/examples/0/$ref'],
                rewritten: false,
            },
        ]),
    );
});

afterEach(() => {
    cleanup();
});

describe('the tab of a shared response', () => {
    it('is titled by the response and lists the shared ones of the folders', async () => {
        await renderTab();

        const kind = tabKindOf('response');

        expect(kind.title(DENIED, translatorIn('en'))).toBe('Denied');
        expect(kind.present?.(DENIED)).toBe(true);
        expect(kind.present?.(responseResourceOf('Gone'))).toBe(false);
        expect(screen.getByRole('status', { name: 'shared' })).toHaveTextContent('Denied');
    });

    it('shows what is typed at once and writes it, taking out what it no longer has', async () => {
        const write = vi.spyOn(bridge.response, 'write');

        await renderTab();
        fireEvent.click(await screen.findByRole('button', { name: 'no' }));

        expect(screen.getByRole('button', { name: 'typed' })).toBeVisible();
        expect(screen.getByRole('status', { name: 'status' })).toHaveTextContent('403');

        await act(() => settleResponse('events', 'Denied'));

        expect(write).toHaveBeenCalledWith({
            workspaceId: 'events',
            name: 'Denied',
            status: '403',
            contentType: 'text/plain',
            body: 'typed',
            description: '',
            responseDescription: '',
            headers: [],
            cookies: [],
            schema: '',
        });
    });

    it('lists the requests that call it, under their collection, and goes to one', async () => {
        await renderTab();

        fireEvent.click(await screen.findByRole('option', { name: /create/u }));

        expect(screen.getByRole('heading', { name: 'shop' })).toBeVisible();
        expect(onOpenItem).toHaveBeenCalled();
    });
});

describe('a shared response changed from a request', () => {
    const answer = { status: '418', contentType: 'text/plain', body: 'from a request' };

    it('is written, shown in its tab and said', async () => {
        const write = vi.spyOn(bridge.response, 'write');

        await renderTab();
        await screen.findByRole('button', { name: 'no' });

        const refused = await act(() => writeSharedResponse('events', 'Denied', answer));

        expect(refused).toBeNull();
        expect(write).toHaveBeenCalledWith(expect.objectContaining(answer));
        expect(screen.getByRole('button', { name: 'from a request' })).toBeVisible();
        expect(await screen.findByText(/^Saved in the shared response “Denied”$/u)).toBeVisible();
    });

    it('answers why disk refused it, and says nothing was written', async () => {
        vi.spyOn(bridge.response, 'write').mockResolvedValue(failure('fs-write', 'no'));
        await renderTab();
        await screen.findByRole('button', { name: 'no' });

        const refused = await act(() => writeSharedResponse('events', 'Denied', answer));

        expect(refused).toBe('fs-write');
        expect(screen.getByRole('button', { name: 'no' })).toBeVisible();
        expect(modelsStore.getState().notice).toBeNull();
    });

    it('is said once when a request parts from it', async () => {
        await renderTab();

        act(() => {
            noteShared({ kind: 'detached', name: 'Denied' });
        });

        await waitFor(() => {
            expect(modelsStore.getState().notice).toBeNull();
        });
        expect(screen.getByText(/no longer uses the shared response/u)).toBeVisible();
    });
});

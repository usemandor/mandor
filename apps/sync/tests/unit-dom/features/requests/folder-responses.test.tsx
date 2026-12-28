import { collectionStore } from '@mandor/collections';
import { envStore } from '@mandor/env';
import { success } from '@mandor/ipc';
import type { FolderChainLevel, ResponseExample } from '@mandor/schema';
import { bridge, settlePendingWrites, shellStore, TabProvider } from '@mandor/shell';
import type { ToastRequest } from '@mandor/ui';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFolderResponsesView } from '../../../../src/renderer/features/requests/components/folder/folder-responses-context.js';
import { FolderResponses } from '../../../../src/renderer/features/requests/components/folder/FolderResponses.js';
import { AppProviders } from '../../support/app-providers.js';

const TAB = { resource: 'mandor://local/local/folder/pedidos', tabId: 'folder-1' };
const DENIED: ResponseExample = {
    body: '{"message":"no"}',
    contentType: 'application/json',
    name: 'Denied',
    schema: '{"$ref": "Error"}',
    status: '401',
};
const GONE: ResponseExample = {
    body: '{"message":"gone"}',
    contentType: 'application/json',
    name: 'Gone',
    status: '404',
};

function chainOf(responses: ResponseExample[]): FolderChainLevel[] {
    return [
        {
            level: 'collection',
            place: { kind: 'folder', path: 'pedidos' },
            name: 'Pedidos',
            settings: { responses },
        },
        { level: 'workspace', place: { kind: 'workspace' }, name: 'Personal', settings: {} },
    ];
}

function writes() {
    return vi.spyOn(bridge.collections, 'writeSettings').mockResolvedValue(success({}));
}

async function show(
    responses: ResponseExample[],
    onNotify?: (request: ToastRequest) => void,
): Promise<void> {
    vi.spyOn(bridge.collections, 'chain').mockResolvedValue(success(chainOf(responses)));
    render(
        <AppProviders onNotify={onNotify}>
            <TabProvider value={TAB}>
                <FolderResponses />
            </TabProvider>
        </AppProviders>,
    );
    await act(() => Promise.resolve());
}

function rows(): string[] {
    return screen.getAllByRole('option').map((row) => row.textContent);
}

async function choose(line: string): Promise<void> {
    const [options] = screen.getAllByRole('button', { name: 'Response options' });

    if (options === undefined) {
        throw new Error('there is no row to work on');
    }

    fireEvent.pointerDown(options, { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole('menuitem', { name: line }));
}

async function written(write: ReturnType<typeof writes>): Promise<unknown> {
    await act(() => settlePendingWrites());

    return write.mock.calls.at(-1)?.[0].patch;
}

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
    envStore.getState().reset();
    collectionStore.setState({
        nodes: [
            {
                kind: 'collection',
                name: 'Pedidos',
                path: 'pedidos',
                children: [
                    {
                        kind: 'item',
                        itemKind: 'request',
                        name: 'Ver',
                        path: 'pedidos/ver',
                        tags: [],
                    },
                    {
                        kind: 'item',
                        itemKind: 'request',
                        name: 'Crear',
                        path: 'pedidos/crear',
                        tags: [],
                    },
                ],
            },
        ],
    });
});

afterEach(async () => {
    cleanup();
    await settlePendingWrites();
    shellStore.getState().reset();
    collectionStore.getState().reset();
    vi.restoreAllMocks();
});

/**
 * `FolderResponses` with its parts: `FolderResponseList`, `FolderResponseRow`,
 * `FolderResponseEditor`, the `folder-responses-context` they share and the notice of
 * `useRemovedResponseToast`.
 */
describe('the answers of a collection or a folder, in its tab', () => {
    it('lists them by code, name and model, under how many requests they stand for', async () => {
        await show([DENIED, GONE]);

        expect(rows()).toEqual(['401DeniedError', '404Gone']);
        expect(screen.getByText('Applies to the 2 requests in Pedidos')).toBeVisible();
        expect(screen.queryByRole('tab', { name: /^Differences/u })).toBeNull();
        expect(screen.getByRole('tab', { name: /^Schema/u })).toHaveAttribute(
            'aria-selected',
            'true',
        );
    });

    it('writes the body of the one in sight and leaves the others as they were', async () => {
        const write = writes();

        await show([DENIED, GONE]);
        fireEvent.click(screen.getByRole('option', { name: /Gone/u }));
        fireEvent.mouseDown(screen.getByRole('tab', { name: /^Body/u }), { button: 0 });
        fireEvent.click(screen.getByRole('tab', { name: /^Body/u }));

        const editor = await editorAt(0);

        act(() => {
            editor.typeOver('lost');
        });

        expect(await written(write)).toEqual({
            responses: [DENIED, { ...GONE, body: 'lost' }],
        });
    });

    it('offers a first one while there is none, and asks its name', async () => {
        const write = writes();

        await show([]);
        fireEvent.click(screen.getByRole('button', { name: 'New response' }));

        expect(screen.getByRole('textbox', { name: 'Response name' })).toHaveTextContent(
            'Response',
        );
        expect(await written(write)).toEqual({
            responses: [
                { body: '', contentType: 'application/json', name: 'Response', status: '401' },
            ],
        });
    });

    it('renames one from the menu of its row', async () => {
        const write = writes();

        await show([DENIED]);
        await choose('Rename');

        const field = screen.getByRole('textbox', { name: 'Response name' });

        field.textContent = 'No session';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'Enter' });

        expect(rows()).toEqual(['401No sessionError']);
        expect(await written(write)).toEqual({ responses: [{ ...DENIED, name: 'No session' }] });
    });

    it('duplicates one, at once', async () => {
        const write = writes();

        await show([DENIED]);
        await choose('Duplicate');

        expect(rows()).toEqual(['401DeniedError', '401Denied copyError']);
        expect(await written(write)).toEqual({
            responses: [DENIED, { ...DENIED, name: 'Denied copy' }],
        });
    });

    it('deletes one at once and puts it back from the notice', async () => {
        const write = writes();
        const onNotify = vi.fn<(request: ToastRequest) => void>();

        await show([DENIED, GONE], onNotify);
        await choose('Delete');

        expect(rows()).toEqual(['404Gone']);

        act(() => {
            onNotify.mock.calls[0]?.[0].action?.onSelect();
        });

        expect(rows()).toEqual(['401DeniedError', '404Gone']);
        expect(await written(write)).toEqual({ responses: [DENIED, GONE] });
    });

    it('draws its menu as the menu of an example: a glyph each, deleting set apart', async () => {
        await show([DENIED]);
        fireEvent.pointerDown(screen.getByRole('button', { name: 'Response options' }), {
            button: 0,
            ctrlKey: false,
        });

        const lines = await screen.findAllByRole('menuitem');
        const separator = screen.getByRole('separator', { hidden: false });

        expect(lines.map((line) => line.querySelector('svg') !== null)).toEqual([true, true, true]);
        expect(separator.nextElementSibling).toHaveTextContent('Delete');
    });

    it('says once what the button that adds one does', async () => {
        await show([DENIED]);

        fireEvent.focus(screen.getByRole('button', { name: 'New response' }));

        expect(await screen.findAllByRole('tooltip')).toHaveLength(1);
    });

    it('says there are no requests yet on a level that has none', async () => {
        collectionStore.setState({
            nodes: [{ kind: 'collection', name: 'Pedidos', path: 'pedidos', children: [] }],
        });

        await show([DENIED]);

        expect(screen.getByText('No requests in Pedidos yet')).toBeVisible();
    });

    it('refuses to draw a part of it on its own', () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        function Alone() {
            useFolderResponsesView();

            return null;
        }

        expect(() => render(<Alone />)).toThrow(/inside FolderResponses/u);
    });
});

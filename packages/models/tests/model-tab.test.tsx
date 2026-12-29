// The tab of a model as an app declares it. Reaches `ModelTextSide`, `ModelDescription`,
// `ModelSchemaEditor`,
// `ModelReadingSide`, `ModelStructure`, `FieldRowLine`, `ModelUsesList`, `UseGroupLines`,
// `UseRow`, `ModelTabMark`, `model-tab-kinds`, `model-use-actions`, `useModelFields`,
// `useModelText`, `useModelUses` and `useOpenUse`.

import { success } from '@mandor/ipc';
import {
    askArrival,
    bridge,
    selectOpenResources,
    shellStore,
    tabKindOf,
    useGivenDescription,
} from '@mandor/shell';
import { DrawnTabPart, translatorIn } from '@mandor/shell/testing/tab-kind';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ModelTabKind, useModelSchemas } from '../src/index.js';
import type { ModelUseActions } from '../src/model-use-actions.js';
import { modelsStore } from '../src/models-store.js';
import { AppProviders } from './support/app-providers.js';
import { modelNode, openWorkspace, resourceOf } from './support/model-tree.js';

const ORDER = resourceOf('Order');
const SCHEMA = JSON.stringify({
    type: 'object',
    required: ['lines'],
    properties: {
        lines: { type: 'array', items: { $ref: 'Line' } },
        total: { type: 'number', description: 'With taxes' },
    },
});
const LINE = JSON.stringify({ properties: { product: { type: 'string' } } });

function Description() {
    const description = useGivenDescription();

    return (
        <button
            onClick={() => {
                description?.onChange('Edited');
            }}
            type="button"
        >
            {description?.value}
        </button>
    );
}

function Count() {
    return <output aria-label="schemas">{useModelSchemas('events').size}</output>;
}

const onOpenItem = vi.fn<ModelUseActions['onOpenItem']>();
const onOpenFolder = vi.fn();

/** The tab of the uses, once they were read: its dot is all it says of how many there are. */
async function usedTab(): Promise<HTMLElement> {
    const tab = await screen.findByRole('tab', { name: 'Used in' });

    await waitFor(() => {
        expect(tab).toHaveAttribute('data-filled');
    });

    return tab;
}

async function renderTab(part: 'body' | 'indicator' = 'body'): Promise<void> {
    render(
        <>
            <ModelTabKind
                onOpenFolder={onOpenFolder}
                onOpenItem={onOpenItem}
                unwrittenMarks={{ request: 'GET' }}
            >
                <Description />
            </ModelTabKind>
            <DrawnTabPart kind="model" part={part} resource={ORDER} tabId="t1" />
            <Count />
        </>,
        { wrapper: AppProviders },
    );
    await act(() => Promise.resolve());
}

beforeEach(() => {
    openWorkspace([modelNode('Order'), modelNode('Line')]);
    onOpenItem.mockClear();
    onOpenFolder.mockClear();
    vi.spyOn(bridge.model, 'read').mockResolvedValue(
        success({ name: 'Order', folder: '', schema: SCHEMA, description: 'An order' }),
    );
    vi.spyOn(bridge.model, 'schemas').mockResolvedValue(
        success([
            { name: 'Order', schema: SCHEMA },
            { name: 'Line', schema: LINE },
        ]),
    );
    vi.spyOn(bridge.model, 'uses').mockResolvedValue(
        success([
            {
                entity: { area: 'collections', workspaceId: 'events', path: 'sales/create' },
                name: 'create',
                at: ['/responseSchemas/201'],
                rewritten: false,
            },
        ]),
    );
    vi.spyOn(bridge.collections, 'tree').mockResolvedValue(
        success([
            {
                kind: 'folder',
                path: 'sales',
                name: 'Sales',
                children: [
                    {
                        kind: 'item',
                        path: 'sales/create',
                        name: 'Create order',
                        itemKind: 'request',
                    },
                ],
            },
        ]) as never,
    );
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the tab of a model', () => {
    it('shows its fields, each one that calls a model leading to it', async () => {
        await renderTab();

        expect(await screen.findByText('With taxes')).toBeInTheDocument();
        expect(screen.getByText('list of')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Open lines' }));

        expect(await screen.findByText('product')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Close lines' }));
        fireEvent.click(screen.getByRole('button', { name: 'Line' }));

        expect(selectOpenResources(shellStore.getState())).toEqual([resourceOf('Line')]);
        expect(screen.getByRole('status', { name: 'schemas' })).toHaveTextContent('2');
    });

    it('lists who uses it and opens the use', async () => {
        await renderTab();

        fireEvent.mouseDown(await usedTab(), { button: 0 });
        fireEvent.click(await screen.findByText('Create order'));

        expect(screen.getByText('Sales')).toBeInTheDocument();
        expect(screen.getByText('response 201')).toBeInTheDocument();
        expect(screen.getByText('GET')).toBeInTheDocument();
        expect(onOpenItem).toHaveBeenCalledWith(
            expect.objectContaining({ workspaceId: 'events', path: 'sales/create' }),
        );
    });

    it('opens a folder on its scripts when one of them calls the model', async () => {
        vi.spyOn(bridge.model, 'uses').mockResolvedValue(
            success([
                {
                    entity: { area: 'collections', workspaceId: 'events', path: 'sales' },
                    name: 'Sales',
                    at: ['/scripts/onResponse/source'],
                    rewritten: false,
                },
            ]),
        );
        await renderTab();

        fireEvent.mouseDown(await usedTab(), { button: 0 });
        fireEvent.click(await screen.findByText('script after the response'));

        expect(onOpenFolder).toHaveBeenCalledWith({
            workspaceId: 'events',
            path: 'sales',
            section: 'scripts',
            aside: false,
        });
        expect(onOpenItem).not.toHaveBeenCalled();
    });

    it('takes the caret of its schema to the call of a model asked for', async () => {
        askArrival({ resource: ORDER, part: 'schema', name: 'Line' });
        await renderTab();

        const editor = await editorAt(0);

        await waitFor(() => {
            expect(editor.caret()).toBe(SCHEMA.indexOf('Line') + 'Line'.length);
        });
    });

    it('takes each place of a line to its own, and the line to the first', async () => {
        vi.spyOn(bridge.model, 'uses').mockResolvedValue(
            success([
                {
                    entity: { area: 'collections', workspaceId: 'events', path: 'sales/create' },
                    name: 'create',
                    at: ['/bodySchema', '/query/page/schema', '/scripts/onResponse/source'],
                    rewritten: false,
                },
            ]),
        );
        await renderTab();

        fireEvent.mouseDown(await usedTab(), { button: 0 });
        fireEvent.click(await screen.findByText('Create order'));
        fireEvent.click(screen.getByRole('button', { name: 'parameter page' }));
        fireEvent.click(screen.getByRole('button', { name: 'script after the response' }), {
            altKey: true,
        });

        expect(onOpenItem.mock.calls.map(([use]) => [use.section, use.aside])).toEqual([
            ['schema', false],
            ['params', false],
            ['scripts', true],
        ]);
    });

    it('opens a use beside when asked with Alt, Ctrl or Cmd', async () => {
        await renderTab();

        fireEvent.mouseDown(await usedTab(), { button: 0 });
        const row = await screen.findByText('Create order');

        for (const held of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
            onOpenItem.mockClear();
            fireEvent.click(row, held);

            expect(onOpenItem).toHaveBeenCalledWith(expect.objectContaining({ aside: true }));
        }
    });

    it('writes its schema and its description behind the typing', async () => {
        const write = vi.spyOn(bridge.model, 'write');

        await renderTab();

        const editor = await editorAt(0);

        editor.typeOver('{}');

        expect(modelsStore.getState().texts[ORDER]?.schema).toContain('{}');

        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Doc' }), { button: 0 });
        fireEvent.click(await screen.findByRole('button', { name: 'An order' }));

        await waitFor(() => {
            expect(write).toHaveBeenCalledWith(expect.objectContaining({ description: 'Edited' }));
        });
    });

    it('wears the mark of a clash on its tab', async () => {
        shellStore.getState().setConflicts([
            {
                at: '2026-12-28T10:00:00.000Z',
                entity: { area: 'model', workspaceId: 'events', name: 'Order' },
                id: 'aaaaaaaaaaaaaaaa',
                name: 'Order',
                open: 1,
                place: {},
                sections: [],
                source: 'merge',
            },
        ]);
        await renderTab('indicator');

        expect(screen.getByRole('img')).toBeInTheDocument();
    });

    it('is titled by its name once the list is there, and lets its text go', async () => {
        await renderTab('indicator');

        const kind = tabKindOf('model');

        expect(kind.title(ORDER, translatorIn())).toBe('Order');

        modelsStore.getState().setText(ORDER, { description: '', schema: '' });
        kind.release?.('t1', ORDER);

        expect(modelsStore.getState().texts[ORDER]).toBeUndefined();
    });
});

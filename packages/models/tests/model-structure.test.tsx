// What the structure of a model reads of the models it calls, as its tab draws it. Reaches
// `ModelStructure`, `FieldRowLine`, `FieldType`, `useModelFields`, `model-fields`, `schema-shape`,
// `type-words`, `schema-reader`, `schema-calls` and `type-parts`.

import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { DrawnTabPart } from '@mandor/shell/testing/tab-kind';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ModelTabKind } from '../src/index.js';
import { AppProviders } from './support/app-providers.js';
import { modelNode, openWorkspace, resourceOf } from './support/model-tree.js';

const ORDER = resourceOf('Order');

type Schemas = Record<string, unknown>;

async function renderStructure(schemas: Schemas, waiting = false): Promise<void> {
    const listed = Object.entries(schemas).map(([name, schema]) => ({
        name,
        schema: JSON.stringify(schema),
    }));

    openWorkspace(listed.map(({ name }) => modelNode(name)));
    vi.spyOn(bridge.model, 'read').mockResolvedValue(
        success({ name: 'Order', folder: '', schema: listed[0]?.schema ?? '', description: '' }),
    );
    vi.spyOn(bridge.model, 'schemas').mockImplementation(() =>
        waiting ? new Promise(() => undefined) : Promise.resolve(success(listed)),
    );
    render(
        <>
            <ModelTabKind onOpenFolder={vi.fn()} onOpenItem={vi.fn()} />
            <DrawnTabPart kind="model" part="body" resource={ORDER} tabId="t1" />
        </>,
        { wrapper: AppProviders },
    );
    await act(() => Promise.resolve());
}

async function open(...fields: string[]): Promise<void> {
    for (const field of fields) {
        fireEvent.click(await screen.findByRole('button', { name: `Open ${field}` }));
    }
}

function rowOf(field: string): HTMLElement {
    const row = screen.getByText(field, { selector: 'span' }).closest('tr');

    if (row === null) {
        throw new Error(`${field} is in no row`);
    }

    return row;
}

function fieldsOf(...names: string[]) {
    return { properties: Object.fromEntries(names.map((name) => [name, { type: 'string' }])) };
}

function calling(model: string) {
    return { $ref: model };
}

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the structure of a model that calls others', () => {
    it('reads a pointer against the model that writes it', async () => {
        const money = { $ref: '#/$defs/Money' };

        await renderStructure({
            Order: {
                properties: { product: calling('Product') },
                $defs: { Money: fieldsOf('mistaken') },
            },
            Product: { properties: { price: money }, $defs: { Money: fieldsOf('amount') } },
        });
        await open('product', 'price');

        expect(await screen.findByText('amount')).toBeInTheDocument();
        expect(screen.queryByText('mistaken')).toBeNull();
    });

    it('tells apart the parts two models name alike', async () => {
        const part = { $ref: '#/$defs/T' };

        await renderStructure({
            Order: {
                properties: { box: part },
                $defs: { T: { properties: { inner: calling('Product') } } },
            },
            Product: { properties: { tag: part }, $defs: { T: fieldsOf('label') } },
        });
        await open('box', 'inner', 'tag');

        expect(await screen.findByText('label')).toBeInTheDocument();
    });

    it('opens a model that is another one, through every name, and stops at a circle', async () => {
        await renderStructure({
            Order: { properties: { main: calling('Alias'), loop: calling('A') } },
            Alias: calling('Middle'),
            Middle: calling('Real'),
            Real: fieldsOf('deep'),
            A: calling('B'),
            B: calling('A'),
        });
        await open('main');

        expect(await screen.findByText('deep')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Open loop' })).toBeNull();
    });

    it('links and opens a model that may also be null', async () => {
        const nothing = { type: 'null' };

        await renderStructure({
            Order: {
                properties: {
                    maybe: { anyOf: [calling('Real'), nothing] },
                    many: { type: 'array', items: { oneOf: [calling('Real'), nothing] } },
                    either: { oneOf: [calling('Real'), calling('Other')] },
                },
            },
            Real: fieldsOf('deep'),
            Other: fieldsOf('wide'),
        });

        await screen.findByText('maybe', { selector: 'span' });

        const maybe = within(rowOf('maybe'));

        expect(maybe.getByRole('button', { name: 'Real' })).toBeInTheDocument();
        expect(rowOf('maybe')).toHaveTextContent(/Real\s*\|\s*null/u);
        expect(rowOf('many')).toHaveTextContent(/list of\s*Real\s*\|\s*null/u);
        expect(within(rowOf('either')).getByRole('button', { name: 'Other' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Open either' })).toBeNull();

        await open('maybe');

        expect(await screen.findByText('deep')).toBeInTheDocument();
    });

    it('says a model that is not there, and links nothing to it', async () => {
        await renderStructure({ Order: { properties: { ghost: calling('Ghost') } } });

        expect(await screen.findByText('Ghost (does not exist)')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Ghost' })).toBeNull();
    });

    it('says nothing of a missing model while the schemas have not arrived', async () => {
        await renderStructure({ Order: { properties: { ghost: calling('Ghost') } } }, true);

        expect(await screen.findByRole('button', { name: 'Ghost' })).toBeInTheDocument();
        expect(screen.queryByText(/does not exist/u)).toBeNull();
    });

    it('asks the schemas of the workspace of the model, whatever one is in front', async () => {
        await renderStructure({ Order: fieldsOf('id') });

        act(() => {
            shellStore.setState({ activeWorkspaceId: 'other' });
        });
        await act(() => Promise.resolve());

        const asked = vi.mocked(bridge.model.schemas).mock.calls;

        expect(asked.map(([input]) => input.workspaceId)).not.toContain('other');
    });
});

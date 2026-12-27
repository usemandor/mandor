import { MessagesProvider } from '@mandor/i18n';
import { defaultSavedGraphqlSchemas, windowBridge } from '@mandor/ipc/testing';
import { success } from '@mandor/ipc';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SchemaSourcePicker } from '../../../src/components/source/SchemaSourcePicker.js';
import { useSavedGraphqlSchema } from '../../../src/hooks/useSavedGraphqlSchema.js';
import type { GraphqlSchemaAsk } from '../../../src/lib/graphql-schema-view.js';
import { answeredFacts } from '../../support/draw-graphql-editor.js';
import { GRAPHQL_CACHE } from '../../support/graphql-cache.js';

const ORDERS = { id: 'orders', name: 'Orders', sdl: 'type Query { order: ID }' };
const BILLING = { id: 'billing', name: 'Billing', sdl: 'type Query { invoice: ID }' };

/** The server answered: its schema is kept, from the hour the test fixture names. */
const INTROSPECTION: GraphqlSchemaAsk = { facts: answeredFacts(GRAPHQL_CACHE), refresh: vi.fn() };

/** Puts the schemas of the workspace on the window double, as main keeps them. */
function seed(...schemas: (typeof ORDERS)[]): void {
    Object.assign(windowBridge().savedGraphqlSchemas, defaultSavedGraphqlSchemas(schemas));
}

/** Keeps the choice the way a request does, and reads the saved schema the way an app does. */
function Chooser({
    initial,
    onChoose,
}: {
    initial: string | undefined;
    onChoose: (id: string | undefined) => void;
}) {
    const [schemaId, setSchemaId] = useState(initial);
    const saved = useSavedGraphqlSchema('w1', schemaId);

    return (
        <SchemaSourcePicker
            ask={schemaId === undefined ? INTROSPECTION : saved}
            onChoose={(next) => {
                setSchemaId(next);
                onChoose(next);
            }}
            schemaId={schemaId}
            workspaceId="w1"
        />
    );
}

function drawPicker(initial: string | undefined, onChoose = vi.fn()): void {
    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}>
                    <Chooser initial={initial} onChoose={onChoose} />
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>,
    );
}

/** Radix opens the menu on pointerdown of its trigger. */
function openMenu(label: string): void {
    fireEvent.pointerDown(screen.getByRole('button', { name: label }), {
        button: 0,
        ctrlKey: false,
    });
}

afterEach(() => {
    cleanup();
});

describe('choosing where a GraphQL request reads its schema (SchemaSourceMenu)', () => {
    it('asks the server by default, with the hour it answered and a way to ask again', () => {
        drawPicker(undefined);

        expect(screen.getByRole('button', { name: 'Server introspection' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Refresh schema' })).toBeVisible();
        expect(screen.getByText(/^Schema from /)).toBeVisible();
    });

    /** SavedSchemaItems: the folder is read when the menu opens, not before. */
    it('lists the schemas of the workspace in the menu and reads the one chosen', async () => {
        const onChoose = vi.fn();

        seed(ORDERS, BILLING);
        drawPicker(undefined, onChoose);
        openMenu('Server introspection');
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Orders' }));

        expect(onChoose).toHaveBeenCalledWith('orders');
        expect(await screen.findByRole('button', { name: 'Orders' })).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Refresh schema' })).toBeNull();
    });

    /** Changes brought from elsewhere reach a menu already open. */
    it('lists a schema that arrives while the menu is open', async () => {
        seed(ORDERS);
        drawPicker(undefined);
        openMenu('Server introspection');
        await screen.findByRole('menuitem', { name: 'Orders' });

        seed(ORDERS, BILLING);
        act(() => {
            windowBridge().emitRepoChanged({
                changes: [{ area: 'graphql-schema', workspaceId: 'w1', id: 'billing' }],
            });
        });

        expect(await screen.findByRole('menuitem', { name: 'Billing' })).toBeVisible();
    });

    it('chooses a schema imported from a file as soon as it lands', async () => {
        const onChoose = vi.fn();

        seed(BILLING);

        const imported = vi
            .spyOn(windowBridge().savedGraphqlSchemas, 'import')
            .mockResolvedValue(success({ id: 'billing', name: 'Billing' }));

        drawPicker(undefined, onChoose);
        openMenu('Server introspection');
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Import file…' }));

        expect(await screen.findByRole('button', { name: 'Billing' })).toBeVisible();
        expect(imported).toHaveBeenCalledWith({ workspaceId: 'w1' });
        expect(onChoose).toHaveBeenCalledWith('billing');
    });
});

describe('the schema of the workspace a request reads (SavedSchemaActions)', () => {
    it('replaces it from a file, under the same id', async () => {
        seed(ORDERS);

        const imported = vi.spyOn(windowBridge().savedGraphqlSchemas, 'import');

        drawPicker('orders');
        fireEvent.click(await screen.findByRole('button', { name: 'Replace from file…' }));

        await waitFor(() => {
            expect(imported).toHaveBeenCalledWith({ replaceId: 'orders', workspaceId: 'w1' });
        });
    });

    /** SchemaSourceRename: the field stands where the menu stood, and the menu wears the new name. */
    it('renames it in a field in place of the menu', async () => {
        seed(ORDERS);
        drawPicker('orders');
        fireEvent.click(await screen.findByRole('button', { name: 'Rename' }));

        const field = screen.getByRole('textbox', { name: 'Schema name' });

        field.textContent = 'Pedidos';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'Enter' });

        expect(await screen.findByRole('button', { name: 'Pedidos' })).toBeVisible();
    });

    it('deletes it once confirmed, and the request goes back to its server', async () => {
        const onChoose = vi.fn();

        seed(ORDERS);
        drawPicker('orders', onChoose);
        fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));

        const dialog = screen.getByRole('alertdialog', { name: 'Delete Orders?' });

        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

        expect(await screen.findByRole('button', { name: 'Server introspection' })).toBeVisible();
        expect(onChoose).toHaveBeenLastCalledWith(undefined);
        expect(await windowBridge().savedGraphqlSchemas.list({ workspaceId: 'w1' })).toEqual(
            success([]),
        );
    });
});

describe('a schema of the workspace that is gone (SchemaSourceStatus)', () => {
    it('says so and offers the way back to the server', async () => {
        const onChoose = vi.fn();

        seed();
        drawPicker('orders', onChoose);

        expect(
            await screen.findByText('That GraphQL schema is no longer in the workspace.'),
        ).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Use introspection' }));

        expect(onChoose).toHaveBeenCalledWith(undefined);
        expect(screen.getByRole('button', { name: 'Server introspection' })).toBeVisible();
    });
});

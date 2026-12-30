import { itemResource } from '@mandor/collections';
import { success } from '@mandor/ipc';
import { defaultSavedGraphqlSchemas, windowBridge } from '@mandor/ipc/testing';
import {
    GRAPHQL_REQUEST_ITEM_KIND,
    graphqlRequestItemSchema,
    type SendableOf,
} from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RequestSections } from '../../../../src/renderer/features/requests/components/panel/RequestSections.js';
import { AppProviders } from '../../support/app-providers.js';
import { GRAPHQL_SECTIONS, lazyLoaded } from '../../support/lazy-loaded.js';

const RESOURCE = itemResource('Local', 'local', 'pedidos');

const TWO = 'query A { a } query B { b }';

const REQUEST: SendableOf<'graphql'> = {
    ...graphqlRequestItemSchema.parse({
        graphql: { operationName: 'A', query: TWO, variables: '' },
        name: 'pedidos',
        url: 'http://localhost/graphql',
    }),
    kind: GRAPHQL_REQUEST_ITEM_KIND,
};

const ORDERS = { id: 'orders', name: 'Orders', sdl: 'type Query { order: ID }' };

function draw(onChange = vi.fn()): void {
    render(
        <RequestSections
            environment={undefined}
            onChange={onChange}
            onVariablesChange={() => undefined}
            request={REQUEST}
            resource={RESOURCE}
        />,
        { wrapper: AppProviders },
    );
}

/** Radix opens the menu on pointerdown of its trigger. */
function openMenu(label: string): void {
    fireEvent.pointerDown(screen.getByRole('button', { name: label }), {
        button: 0,
        ctrlKey: false,
    });
}

describe('the sections of a GraphQL request (GraphqlSections)', () => {
    beforeEach(() => {
        shellStore.getState().reset();
    });

    afterEach(() => {
        cleanup();
        shellStore.getState().reset();
    });

    /** RequestSectionStrip: the strip lists the halves of the kind, and a GraphQL one has no Body. */
    it('opens on the operation, with what reaches the server one tab away', async () => {
        draw();
        await lazyLoaded(GRAPHQL_SECTIONS);

        expect(await screen.findByRole('tab', { name: 'Query', selected: true })).toBeVisible();
        expect(screen.getByRole('tab', { name: 'Headers' })).toBeVisible();
        expect(screen.getByRole('tab', { name: 'Schema' })).toBeVisible();
        expect(screen.getByRole('tab', { name: 'Settings' })).toBeVisible();
        expect(screen.queryByRole('tab', { name: 'Body' })).toBeNull();
    });

    /** GraphqlOperation: the block goes back as the graphql of the request, with no body type. */
    it('hands the operation the caret chose back as the graphql of the request', async () => {
        const onChange = vi.fn();

        draw(onChange);
        (await editorAt(0)).click(TWO.indexOf('b }'));

        expect(onChange).toHaveBeenLastCalledWith({
            graphql: { operationName: 'B', query: TWO, variables: '' },
        });
    });

    /** GraphqlRail: one rail the height of the operation, with the documentation one button away. */
    it('draws the query edge to edge, with its documentation as a button of the rail', async () => {
        draw();
        await lazyLoaded(GRAPHQL_SECTIONS);

        const rail = await screen.findByRole('toolbar', { name: 'Editor actions' });
        const query = rail.closest('[data-part="request-query"]');

        expect(query).not.toBeNull();
        expect(query?.closest('[data-part="request-section-body"]')).toBeNull();
        await waitFor(() => {
            expect(within(rail).getByRole('button', { name: 'Documentation' })).toHaveAttribute(
                'aria-pressed',
                'true',
            );
        });
    });

    /** SchemaImportButton: written inside the documentation, where it waits for a schema. */
    it('imports a schema from where the documentation waits for one, and reads it', async () => {
        const onChange = vi.fn();
        const imported = vi
            .spyOn(windowBridge().savedGraphqlSchemas, 'import')
            .mockResolvedValue(success({ id: 'orders', name: 'Orders' }));

        draw(onChange);
        fireEvent.click(await screen.findByRole('button', { name: 'Import schema' }));

        await waitFor(() => {
            expect(onChange).toHaveBeenCalledWith({ schema: 'orders' });
        });
        expect(imported).toHaveBeenCalledWith({ workspaceId: 'local' });
    });

    it('reads its schema from the one chosen among the schemas of the workspace', async () => {
        const onChange = vi.fn();

        Object.assign(windowBridge().savedGraphqlSchemas, defaultSavedGraphqlSchemas([ORDERS]));
        draw(onChange);
        fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Schema' }));
        openMenu('Server introspection');
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Orders' }));

        expect(onChange).toHaveBeenCalledWith({ schema: 'orders' });
    });

    /** RequestMetaPanels: settings, doc and scripts are the same panels a request of HTTP has. */
    it('hands what was edited in its settings to its owner as the changes of the request', async () => {
        const onChange = vi.fn();

        draw(onChange);
        fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Settings' }));
        fireEvent.input(screen.getByRole('textbox', { name: 'Timeout' }), {
            target: { textContent: '5000' },
        });

        expect(onChange).toHaveBeenCalledWith({
            settings: expect.objectContaining({ timeoutMs: 5000 }) as unknown,
        });
    });
});

import { collectionStore } from '@mandor/collections';
import { createOperationItem, type OperationItem } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OperationSheet } from '../../../../../../src/renderer/features/operations/components/sheet/OperationSheet.js';
import { operationsStore } from '../../../../../../src/renderer/features/operations/operations-store.js';
import { drawItem } from '../../../../sheet/draw-item.js';

const RESOURCE = 'mandor://local/events/item/en-vivo';

const QUERY = 'subscription EnVivo($desde: DateTime!, $tope: Int = 5) { pedidos { id } }';

const OPERATION: OperationItem = createOperationItem({
    description: 'Los pedidos según llegan.',
    graphql: { query: QUERY, variables: '{ "desde": "hoy" }' },
    name: 'En vivo',
});

function draw(operation: OperationItem): void {
    operationsStore.getState().setOperation(RESOURCE, operation);
    drawItem(RESOURCE, <OperationSheet />);
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    operationsStore.getState().reset();
    collectionStore
        .getState()
        .setNodes([
            { itemKind: 'operation', kind: 'item', name: 'En vivo', path: 'en-vivo', tags: [] },
        ]);
});

afterEach(() => {
    cleanup();
    operationsStore.getState().reset();
    shellStore.getState().reset();
});

describe('the sheet of an operation (SheetVariables, useCollectionName)', () => {
    it('heads itself as a GraphQL operation and says what kind it runs', () => {
        draw(OPERATION);

        expect(byPart('sheet-origin')).toHaveTextContent('GraphQL operation');
        expect(byPart('sheet-lead')).toHaveTextContent('Los pedidos según llegan.');
        expect(byPart('sheet-format')).toHaveTextContent('subscription');
    });

    it('lists the variables it declares, with what is written for each or its default', () => {
        draw(OPERATION);
        expect(screen.getByRole('tab', { name: 'Variables' })).toHaveAttribute('data-filled');
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Variables' }));

        const rows = within(screen.getByRole('list', { name: 'Variables' })).getAllByRole(
            'listitem',
        );

        expect(rows[0]).toHaveTextContent('$desdeDateTime!"hoy"');
        expect(rows[1]).toHaveTextContent('$topeInt5');
    });

    it('opens on the section last picked in a sheet of an operation', () => {
        shellStore.setState({ lastSections: { operation: 'variables' } });
        draw(OPERATION);

        expect(screen.getByRole('tab', { name: 'Variables', selected: true })).toBeVisible();
    });

    it('offers neither variables nor description to an operation that has none', () => {
        draw({ ...OPERATION, description: undefined, graphql: { query: '{ a }', variables: '' } });

        expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Operation']);
        expect(byPart('sheet-format')).toHaveTextContent('query');
    });

    it('draws nothing while the operation is not there', () => {
        vi.spyOn(window.mandor.collections, 'readItem').mockReturnValue(
            new Promise(() => undefined),
        );

        drawItem(RESOURCE, <OperationSheet />);

        expect(screen.queryByRole('article')).toBeNull();
    });
});

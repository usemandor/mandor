import { collectionStore } from '@mandor/collections';
import { success } from '@mandor/ipc';
import { createOperationItem, type OperationItem } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OperationSheet } from '../../../../../../src/renderer/features/operations/components/sheet/OperationSheet.js';
import { operationsStore } from '../../../../../../src/renderer/features/operations/operations-store.js';
import { drawItem } from '../../../../sheet/draw-item.js';

const RESOURCE = 'mandor://local/events/item/en-vivo';

/** Longer than the pause the writer waits for. */
const AFTER_THE_PAUSE = 2000;

const OPERATION: OperationItem = createOperationItem({
    graphql: { query: 'query EnVivo { pedidos { id } }', variables: '' },
    name: 'En vivo',
});

async function draw(operation: OperationItem = OPERATION): Promise<void> {
    operationsStore.getState().setOperation(RESOURCE, operation);
    drawItem(RESOURCE, <OperationSheet />);
    await editorAt(0);
}

function press(name: string): void {
    fireEvent.click(screen.getByRole('button', { name }));
}

function pick(name: string): void {
    fireEvent.mouseDown(screen.getByRole('tab', { name }));
}

function rail(): (string | null)[] {
    const buttons = within(screen.getByRole('toolbar', { name: 'Editor actions' })).getAllByRole(
        'button',
    );

    return buttons.map((button) => button.getAttribute('aria-label'));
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
    vi.useRealTimers();
    operationsStore.getState().reset();
    shellStore.getState().reset();
});

// OperationQueryPart, OperationVariablesPart, OperationRail, FormatButton, useOperationEdit.
describe('writing on the sheet of an operation', () => {
    it('writes query, variables and description once the typing stops', async () => {
        vi.useFakeTimers();

        const write = vi
            .spyOn(window.mandor.collections, 'writeItem')
            .mockResolvedValue(success({}));

        await draw();
        press('Edit');
        (await editorAt(0)).typeOver('query Otra { pedidos { id } }');
        pick('Variables');
        (await editorAt(0)).typeOver('{ "tope": 1 }');
        pick('Description');
        (await editorAt(0)).typeOver('Lo que llega.');
        await act(async () => {
            await vi.advanceTimersByTimeAsync(AFTER_THE_PAUSE);
        });

        expect(write.mock.calls.at(-1)?.[0].fields).toMatchObject({
            description: 'Lo que llega.',
            graphql: { query: 'query Otra { pedidos { id } }', variables: '{ "tope": 1 }' },
        });
    });

    it('offers in the rail the layout of the open part, and lays the query out', async () => {
        await draw();
        press('Edit');

        expect(rail()).toEqual(['View it', 'Beautify']);

        press('Beautify');
        const query = await editorAt(0);

        await waitFor(() => {
            expect(query.text()).toContain('\n');
        });

        pick('Variables');

        expect(rail()).toEqual(['View it', 'Format']);

        press('Format');
        pick('Description');

        expect(rail()).toEqual(['View it']);
    });
});

import { ItemProvider, itemResource } from '@mandor/collections';
import { createOperationItem, OPERATION_ITEM_KIND } from '@mandor/schema';
import { shellStore, TabProvider } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OperationPanel } from '../../../../../../src/renderer/features/operations/components/panel/OperationPanel.js';
import { operationsStore } from '../../../../../../src/renderer/features/operations/operations-store.js';
import { liveOperationsStore } from '../../../../../../src/renderer/operation-composer/live-operations-store.js';
import type {
    OutboundOperation,
    OutboundTarget,
} from '../../../../../../src/renderer/outbound/outbound-port.js';
import { registerOutboundPort } from '../../../../../../src/renderer/outbound/outbound-registry.js';
import { asyncBridge } from '../../../../../../src/renderer/app/async-bridge.js';
import { AppProviders } from '../../../../support/app-providers.js';

const RESOURCE = itemResource('Local', 'local', 'tick');
const QUERY = 'subscription Tick { tick }';
const OPERATION = createOperationItem({
    graphql: { operationName: 'Tick', query: QUERY, variables: '' },
    name: 'Tick',
});

/** Longer than the pause the writer waits for, so the timer has certainly gone off. */
const AFTER_THE_PAUSE = 2000;

const started: { operation: OutboundOperation; targetId: string }[] = [];
let offPort: () => void = () => undefined;

function target(id: string, live: boolean): OutboundTarget {
    return { environmentId: null, id, live, name: id, transport: 'graphql', url: 'ws://host' };
}

function draw(): void {
    render(
        <ItemProvider value={{ resource: RESOURCE, saved: undefined }}>
            <TabProvider value={{ resource: RESOURCE, tabId: RESOURCE }}>
                <OperationPanel />
            </TabProvider>
        </ItemProvider>,
        { wrapper: AppProviders },
    );
}

beforeEach(() => {
    vi.restoreAllMocks();
    started.length = 0;
    shellStore.getState().reset();
    operationsStore.getState().reset();
    liveOperationsStore.getState().reset();
    offPort = registerOutboundPort({
        createTarget: () => Promise.resolve(null),
        open: () => undefined,
        send: () => Promise.resolve(),
        startOperation: (targetId, operation) => {
            started.push({ operation, targetId });

            return Promise.resolve(true);
        },
        subscribe: () => () => undefined,
        targets: () => [target('gateway', true)],
    });
});

afterEach(() => {
    // The window goes first: resetting a store under a mounted tree is an update outside act.
    cleanup();

    vi.useRealTimers();
    offPort();
    operationsStore.getState().reset();
    liveOperationsStore.getState().reset();
    shellStore.getState().reset();
});

describe('the panel of an operation', () => {
    it('draws its toolbar and the editor of the query once the operation is read', async () => {
        operationsStore.getState().setOperation(RESOURCE, OPERATION);

        draw();

        expect(byPart('operation-panel')).toBeVisible();
        expect(byPart('operation-toolbar')).toBeVisible();
        expect((await editorAt(0)).text()).toBe(QUERY);
    });

    /** The send is the first button of the rail beside the query, ahead of the tools of the editor. */
    it('leads the rail of the query with the send', async () => {
        operationsStore.getState().setOperation(RESOURCE, OPERATION);

        draw();
        await editorAt(0);

        const buttons = within(
            screen.getByRole('toolbar', { name: 'Editor actions' }),
        ).getAllByRole('button');

        expect(buttons.map((button) => button.getAttribute('aria-label')).slice(0, 2)).toEqual([
            'Send',
            'Beautify',
        ]);
        expect(byPart('operation-toolbar').contains(buttons[0] ?? null)).toBe(false);
    });

    /** GraphqlRunName in the toolbar: an operation of the collection that holds several says which. */
    it('says which operation the send runs once the document holds several', async () => {
        operationsStore.getState().setOperation(
            RESOURCE,
            createOperationItem({
                graphql: {
                    operationName: 'Tock',
                    query: `${QUERY}\nsubscription Tock { tock }`,
                    variables: '',
                },
                name: 'Two',
            }),
        );

        draw();
        await editorAt(0);

        expect(screen.getByRole('note', { name: 'Runs Tock' })).toBeVisible();
    });

    it('says nothing of the operation while the document holds one', async () => {
        operationsStore.getState().setOperation(RESOURCE, OPERATION);

        draw();
        await editorAt(0);

        expect(screen.queryByRole('note')).toBeNull();
    });

    it('draws nothing while the operation is not there', () => {
        vi.spyOn(asyncBridge.collections, 'readItem').mockReturnValue(new Promise(() => undefined));

        draw();

        expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    });

    it('sends the operation as it was written, through the only connection that is up', async () => {
        operationsStore.getState().setOperation(RESOURCE, OPERATION);

        draw();
        fireEvent.click(screen.getByRole('button', { name: 'Send' }));

        await vi.waitFor(() => {
            expect(started).toHaveLength(1);
        });
        expect(started[0]).toMatchObject({
            operation: { block: OPERATION.graphql, itemPath: 'tick', origin: 'Tick' },
            targetId: 'gateway',
        });
        expect(liveOperationsStore.getState().byConnection['gateway']).toHaveLength(1);
    });

    it('writes an edited query to the file once the typing stops', async () => {
        vi.useFakeTimers();
        operationsStore.getState().setOperation(RESOURCE, OPERATION);

        const write = vi
            .spyOn(asyncBridge.collections, 'writeItem')
            .mockResolvedValue({ ok: true, value: {} });

        draw();
        (await editorAt(0)).typeOver('subscription Tock { tock }');

        await act(async () => {
            await vi.advanceTimersByTimeAsync(AFTER_THE_PAUSE);
        });

        expect(write.mock.calls.at(-1)?.[0].fields).toMatchObject({ kind: OPERATION_ITEM_KIND });
    });
});

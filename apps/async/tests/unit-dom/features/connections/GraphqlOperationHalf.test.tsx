import { shellStore } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { connectionsStore } from '../../../../src/renderer/features/connections/index.js';
import { composerEventsStore } from '../../../../src/renderer/events/composer-events-store.js';
import { liveOperationsStore } from '../../../../src/renderer/operation-composer/live-operations-store.js';
import { operationComposerStore } from '../../../../src/renderer/operation-composer/operation-composer-store.js';
import type { OutboundOperation } from '../../../../src/renderer/outbound/outbound-port.js';
import { registerOutboundPort } from '../../../../src/renderer/outbound/outbound-registry.js';
import { mountGraphqlPanel } from './support/mount-connection-panel.js';

const QUERY = 'subscription Tick { tick }';

const started: { operation: OutboundOperation; targetId: string }[] = [];
let offPort: () => void = () => undefined;

beforeEach(() => {
    started.length = 0;
    composerEventsStore.getState().reset();
    operationComposerStore.getState().reset();
    liveOperationsStore.getState().reset();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
    offPort = registerOutboundPort({
        createTarget: () => Promise.resolve(null),
        open: () => undefined,
        send: () => Promise.resolve(),
        startOperation: (targetId, operation) => {
            started.push({ operation, targetId });

            return Promise.resolve(true);
        },
        subscribe: () => () => undefined,
        targets: () => [],
    });
});

afterEach(() => {
    // The window goes first: resetting a store under a mounted panel is an update outside act.
    cleanup();

    offPort();
    composerEventsStore.getState().reset();
    operationComposerStore.getState().reset();
    liveOperationsStore.getState().reset();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
});

describe('the half of the operation of a GraphQL connection', () => {
    it('opens a blank editor with the caret in its query once one is asked for', async () => {
        await mountGraphqlPanel();

        expect((await editorAt(0)).text()).toBe('');
        await waitFor(() => {
            expect(byPart('graphql-query-text').contains(document.activeElement)).toBe(true);
        });
    });

    it('holds what is typed in the composer as free text with no file behind it', async () => {
        await mountGraphqlPanel();

        await act(async () => {
            (await editorAt(0)).typeOver(QUERY);
        });

        const composed = operationComposerStore.getState().byConnection['alpha'];

        expect(composed?.graphql.query).toBe(QUERY);
        expect(composed?.dirty).toBe(true);
        expect(composed?.resource).toBe('');
    });

    it('sends what it holds through this connection and keeps it on the live ones', async () => {
        await mountGraphqlPanel();
        await act(async () => {
            (await editorAt(0)).typeOver(QUERY);
        });

        fireEvent.click(screen.getByRole('button', { name: 'Send' }));

        await waitFor(() => {
            expect(started).toHaveLength(1);
        });
        expect(started[0]?.targetId).toBe('alpha');
        expect(started[0]?.operation.block.query).toBe(QUERY);
        expect(started[0]?.operation.itemPath).toBeNull();
        expect(liveOperationsStore.getState().byConnection['alpha']).toHaveLength(1);
    });

    /** GraphqlRunName beside the send: the one operation of a document needs no name said. */
    it('says which operation the send runs once the document holds several', async () => {
        operationComposerStore.getState().select('alpha', {
            graphql: {
                operationName: 'Create',
                query: 'query List { a }\nmutation Create { b }',
                variables: '',
            },
            name: 'Two',
            resource: '',
        });
        await mountGraphqlPanel();

        expect(screen.getByRole('note', { name: 'Runs Create' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled();
    });

    it('says nothing of the operation while the document holds one', async () => {
        operationComposerStore.getState().select('alpha', {
            graphql: { operationName: 'Tick', query: QUERY, variables: '' },
            name: 'Tick',
            resource: '',
        });
        await mountGraphqlPanel();

        expect(screen.queryByRole('note')).toBeNull();
    });

    it('names the operation of the collection it holds, and lets it go from its band', async () => {
        operationComposerStore.getState().select('alpha', {
            graphql: { query: QUERY, variables: '' },
            name: 'Tick',
            resource: 'mandor://demo/payments/item/operation/tick',
        });
        await mountGraphqlPanel();

        expect((await editorAt(0)).text()).toBe(QUERY);

        fireEvent.click(screen.getByRole('button', { name: 'Close the operation' }));

        await waitFor(() => {
            expect(screen.getByText('No operation open')).toBeVisible();
        });
        expect(operationComposerStore.getState().byConnection['alpha']).toBeUndefined();
    });
});

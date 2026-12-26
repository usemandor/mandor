import { ROOT_GROUP_ID } from '@mandor/ipc';
import { shellStore } from '@mandor/shell';
import type { ConnectionTransport } from '@mandor/schema';
import { byPart } from '@mandor/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect } from 'vitest';

import { ConnectionPanel } from '../../../../../src/renderer/features/connections/components/panel/ConnectionPanel.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/index.js';
import { operationComposerStore } from '../../../../../src/renderer/operation-composer/operation-composer-store.js';
import { AppProviders } from '../../../support/app-providers.js';
import { GRAPHQL_OPERATION_HALF, lazyLoaded } from '../../../support/lazy-loaded.js';

const RESOURCE = 'mandor://demo/payments/connection/alpha';

/**
 * Opens the tab of one connection of the given transport and draws its panel: the window the
 * half of the event is looked at in. The connection is `alpha`, in the workspace `payments`.
 */
export function mountConnectionPanel(transport: ConnectionTransport): void {
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'payments' });
    shellStore.getState().openTab(ROOT_GROUP_ID, {
        id: 'alpha',
        kind: 'connection',
        resource: RESOURCE,
    });
    connectionsStore.getState().upsertConnection({
        environmentId: null,
        headers: [],
        id: 'alpha',
        name: 'Gateway',
        transport,
        url: 'wss://example.test/graphql',
    });
    render(<ConnectionPanel connectionId="alpha" resource={RESOURCE} />, {
        wrapper: AppProviders,
    });
}

/**
 * Draws the panel of a GraphQL connection with an operation to look at, and waits for its editor:
 * the one of GraphQL loads the first time one is drawn, not with the window. A connection with
 * nothing mounted is asked for a blank one, the way a person writes one by hand.
 */
export async function mountGraphqlPanel(): Promise<void> {
    mountConnectionPanel('graphql');

    if (operationComposerStore.getState().byConnection['alpha'] === undefined) {
        fireEvent.click(screen.getByRole('button', { name: 'Write an operation' }));
    }

    await lazyLoaded(GRAPHQL_OPERATION_HALF);

    expect(byPart('connection-operation')).toBeVisible();
}

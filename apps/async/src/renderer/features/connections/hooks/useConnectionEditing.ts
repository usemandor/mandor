import { envStore } from '@mandor/env';
import {
    type Connection,
    type ConnectionTransport,
    type Environment,
    urlForTransport,
    type Variable,
} from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';

import { addressToKeep } from '../lib/address-to-keep.js';
import { scheduleConnectionWrite, type ConnectionWrite } from '../lib/pending-connection-write.js';
import { updateConnectionEnvironment } from '../lib/update-connection-environment.js';
import type { WorkspaceScope } from '../lib/workspace-scope.js';
import { useConnectionEnvironmentId } from './useConnectionEnvironmentId.js';

type ConnectionEditingOptions = {
    connection: Connection | undefined;
    /** The environments the workspace holds: one of them carries the variables to write. */
    environments: readonly Environment[];
    scope: WorkspaceScope | null;
};

/**
 * Every edit of the connection saves itself: the url, the headers and the description land on
 * disk once the typing stops, and a change that carries nothing — opening the picker, or the
 * focus leaving a field untouched — writes nothing at all. The variables go to the environment
 * the connection resolves against, which saves itself the same way. The panel hands the edits
 * down as props.
 */
export function useConnectionEditing({
    connection,
    environments,
    scope,
}: ConnectionEditingOptions) {
    const environmentId = useConnectionEnvironmentId(connection);
    const environment = environments.find((entry) => entry.id === environmentId);

    function edit(change: ConnectionWrite): void {
        if (connection === undefined || scope === null) {
            return;
        }

        scheduleConnectionWrite(scope, connection, change);
    }

    function onDescriptionChange(description: string): void {
        if ((connection?.description ?? '') === description) {
            return;
        }

        edit({ description });
    }

    /**
     * The environment writes at once, not after a pause: a live socket reopens against it. Null
     * takes the connection's own away, and it follows the window.
     */
    function onEnvironmentChange(own: string | null): void {
        if (connection === undefined || scope === null || connection.environmentId === own) {
            return;
        }

        fireAndForget(updateConnectionEnvironment(scope, connection, own));
    }

    /** The url moves with the transport, so a switch never leaves one the new transport cannot dial. */
    function onTransportChange(transport: ConnectionTransport): void {
        if (connection === undefined || connection.transport === transport) {
            return;
        }

        edit({ transport, url: urlForTransport(connection.url, transport) });
    }

    function onUrlChange(url: string): void {
        if (connection === undefined || connection.url === url) {
            return;
        }

        edit({ url });
    }

    /** Leaving the address writes it whole: what was typed with no scheme shows the one it has. */
    function onUrlLeave(): void {
        if (connection !== undefined) {
            onUrlChange(addressToKeep(connection.url, connection.transport));
        }
    }

    function onVariablesChange(variables: readonly Variable[]): void {
        if (scope !== null && connection !== undefined && environment !== undefined) {
            fireAndForget(
                envStore.getState().setVariables(scope.workspaceId, environment.id, variables),
            );
        }
    }

    return {
        environment,
        onDescriptionChange,
        onEnvironmentChange,
        onTransportChange,
        onUrlChange,
        onUrlLeave,
        onVariablesChange,
    };
}

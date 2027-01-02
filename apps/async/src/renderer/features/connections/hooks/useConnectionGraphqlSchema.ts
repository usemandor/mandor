import { envStore, useResolvedKey } from '@mandor/env';
import {
    useIntrospectedSchema,
    useSavedGraphqlSchema,
    type GraphqlSchemaAsk,
} from '@mandor/graphql-editor';
import type { Connection } from '@mandor/schema';
import { useStore } from 'zustand';

import { asyncBridge } from '../../../app/async-bridge.js';
import { addressToKeep } from '../lib/address-to-keep.js';
import { connectionsStore } from '../connections-store.js';
import { selectConnectionStateFor } from '../selectors.js';
import { useConnectionEnvironmentId } from './useConnectionEnvironmentId.js';
import { useWorkspaceScope } from './useWorkspaceScope.js';

/**
 * The schema a GraphQL connection reads: the one of the workspace it chose, or else what its
 * server answers. Only one of the two is read; the other stays quiet. The server is asked through
 * the open socket, by hand, once what was kept for the url and the environment has been read;
 * with the socket shut the ask fails and says to connect first, what was kept stays, and the
 * error is gone as soon as the connection opens, without asking by itself.
 */
export function useConnectionGraphqlSchema(connection: Connection): GraphqlSchemaAsk {
    const workspaceId = useWorkspaceScope()?.workspaceId;
    const open = useStore(connectionsStore, selectConnectionStateFor(connection.id)) === 'open';
    const chosen = connection.graphql?.schema;
    const environmentId = useConnectionEnvironmentId(connection);
    const environment = useStore(envStore, (state) =>
        state.environments.find((each) => each.id === environmentId),
    );
    const url = addressToKeep(connection.url, connection.transport);
    const server = useResolvedKey(environment, workspaceId ?? null, null, url);
    const place =
        workspaceId === undefined
            ? null
            : JSON.stringify([connection.id, environmentId, server, workspaceId]);
    const input = () => ({
        connectionId: connection.id,
        environmentId,
        url,
        workspaceId: workspaceId ?? '',
    });
    const introspected = useIntrospectedSchema({
        askable: open,
        asking: chosen === undefined,
        introspect: () => asyncBridge.ws.introspectGraphqlSchema(input()),
        place,
        read: () => asyncBridge.ws.readGraphqlSchema(input()),
    });
    const saved = useSavedGraphqlSchema(workspaceId, chosen);

    return chosen === undefined ? introspected : saved;
}

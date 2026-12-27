import { envStore, rulingEnvironmentId, useResolvedKey } from '@mandor/env';
import { useIntrospectedSchema } from '@mandor/graphql-editor';
import { itemParentOf, type SendableItem } from '@mandor/schema';
import { useStore } from 'zustand';

import { syncBridge } from '../../../app/sync-bridge.js';
import { requestPartsOf } from '../lib/request-parts.js';
import { withRequestDefaults } from '../lib/send-input.js';

/**
 * The schema the server of a GraphQL request answers with: the one kept for the server it points
 * at, read when it is first looked at and again whenever that server changes: another url,
 * another query, another environment, another value of a variable any of them names. Off for a request that speaks no GraphQL, or reads a schema
 * of the workspace instead, which then reads and asks nothing.
 */
export function useGraphqlSchema(
    resource: string,
    request: SendableItem,
    asking: boolean,
): ReturnType<typeof useIntrospectedSchema> {
    const parts = requestPartsOf(resource);
    const workspaceId = parts?.workspaceId;
    // A request saved nowhere has no path in a collection, and it asks and reads all the same.
    const itemPath = parts?.path ?? null;
    const environmentId = useStore(envStore, (state) =>
        workspaceId === undefined ? null : rulingEnvironmentId(state, workspaceId, undefined),
    );
    const environment = useStore(envStore, (state) =>
        state.environments.find((each) => each.id === environmentId),
    );
    const server = useResolvedKey(
        environment,
        workspaceId ?? null,
        itemParentOf(itemPath),
        JSON.stringify([request.url, request.query, request.pathParams]),
    );
    const place =
        workspaceId === undefined
            ? null
            : JSON.stringify([environmentId, itemPath, workspaceId, server]);
    const input = () => ({
        environmentId,
        itemPath,
        request: withRequestDefaults(request),
        workspaceId: workspaceId ?? '',
    });

    return useIntrospectedSchema({
        asking,
        introspect: () => syncBridge.graphql.introspect(input()),
        place,
        read: () => syncBridge.graphql.readSchema(input()),
    });
}

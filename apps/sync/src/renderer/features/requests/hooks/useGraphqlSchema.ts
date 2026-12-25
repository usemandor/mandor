import { envStore, rulingEnvironmentId } from '@mandor/env';
import { useIntrospectedSchema } from '@mandor/graphql-editor';
import type { SendableItem } from '@mandor/schema';
import { useStore } from 'zustand';

import { syncBridge } from '../../../app/sync-bridge.js';
import { requestPartsOf } from '../lib/request-parts.js';
import { withRequestDefaults } from '../lib/send-input.js';

/**
 * The schema the server of a GraphQL request answers with: the one kept for the server it points
 * at, read when it is first looked at and again whenever that server changes: another url,
 * another query, another environment. Off for a request that speaks no GraphQL, or reads a schema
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
    const place =
        workspaceId === undefined
            ? null
            : JSON.stringify([environmentId, itemPath, workspaceId, request.url, request.query]);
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

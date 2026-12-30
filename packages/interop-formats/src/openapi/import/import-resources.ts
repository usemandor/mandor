import {
    claimRoute,
    collectionResourceOf,
    type ImportResource,
    type InteropDocument,
    type InteropScope,
    modelResourceOf,
    responseResourceOf,
    type TakenRoutes,
    givenNameOf,
} from '@mandor/interop-core';

import type { HttpOperation } from './map-operations.js';
import { requestResourceOf } from './request-resource.js';
import { scopeRulesOf } from './scope-rules.js';
import { folderTagOf, tagFoldersOf } from './tag-folders.js';

/**
 * The document as the resources a workspace holds: what the scope puts above the requests for them
 * to lean on, the folders the tag an operation opens with names, in the order the document declares
 * them, and one request per operation. An operation with no tag sits at the top of the collection.
 */
export function importResourcesOf(
    document: InteropDocument,
    scope: InteropScope,
): ImportResource[] {
    const operations = document.operations.filter(
        (operation): operation is HttpOperation => operation.http !== undefined,
    );
    const collection = collectionResourceOf({
        name: document.name,
        description: document.description,
        origin: { kind: 'openapi', sourceId: document.sourceId },
    });
    // The folders claim first, so a request with no tag that lands beside them never takes the
    // segment of a directory that is already there.
    const taken: TakenRoutes = new Map();
    const folders = tagFoldersOf(document, collection.route, taken);
    const rules = scopeRulesOf(scope);
    const context = {
        sourceId: document.sourceId,
        security: document.security,
        workspaceScheme: rules.inheritedScheme(document),
        publicAuth: rules.publicAuth(document),
        defaultSecurity: document.defaultSecurity,
        base: rules.base(document),
        ownBase: rules.ownBase,
    };
    const items = operations.map((operation) =>
        requestResourceOf(operation, operation.http, {
            ...context,
            route: claimRoute(
                taken,
                folders.get(folderTagOf(operation))?.route ?? collection.route,
                givenNameOf(operation),
                'request',
            ),
        }),
    );

    const origin = { kind: 'openapi', sourceId: document.sourceId } as const;
    const models = (document.models ?? []).map((model) => modelResourceOf(model, origin));

    const responses = (document.responses ?? []).map((each) => responseResourceOf(each, origin));

    return [
        ...rules.above(document),
        collection,
        ...folders.values(),
        ...models,
        ...responses,
        ...items,
    ];
}

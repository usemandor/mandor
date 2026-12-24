import {
    claimRoute,
    collectionResourceOf,
    type ImportResource,
    type InteropDocument,
    type InteropOperation,
    type InteropScope,
    type TakenRoutes,
} from '@mandor/interop-core';

import { environmentResourcesOf } from './environment-resources.js';
import { requestResourceOf } from './request-resource.js';
import { scopeRulesOf } from './scope-rules.js';
import { workspaceResourceOf } from './workspace-auth.js';

/**
 * The whole document as the resources a workspace holds: the auth of the workspace file, one
 * environment per server, one folder per tag an operation opens with, in the order the document
 * declares them, and one request per operation. An operation with no tag sits at the top of the
 * collection. The scope says what a
 * request leans on above it: the environment and the auth of the workspace, or the server of the
 * document and its own auth. Cutting what the scope does not cover is the pipeline's, not the format's.
 */
export function importResourcesOf(
    document: InteropDocument,
    scope: InteropScope,
): ImportResource[] {
    const workspace = workspaceResourceOf(document);
    const collection = collectionResourceOf({
        name: document.name,
        description: document.description,
        origin: { kind: 'openapi', sourceId: document.sourceId },
    });
    // The folders claim first, so a request with no tag that lands beside them never takes the
    // segment of a directory that is already there.
    const taken: TakenRoutes = new Map();
    const folders = foldersOf(document, collection.route, taken);
    const rules = scopeRulesOf(scope);
    const context = {
        sourceId: document.sourceId,
        security: document.security,
        workspaceScheme: rules.inheritedScheme(document),
        defaultSecurity: document.defaultSecurity,
        base: rules.base(document),
    };
    const items = document.operations.flatMap((operation) =>
        operation.http === undefined
            ? []
            : [
                  requestResourceOf(operation, operation.http, {
                      ...context,
                      route: claimRoute(
                          taken,
                          folderOf(operation, folders)?.route ?? collection.route,
                          operation.name,
                          'request',
                      ),
                  }),
              ],
    );

    return [
        ...(workspace === undefined ? [] : [workspace]),
        ...environmentResourcesOf(document),
        collection,
        ...folders.values(),
        ...items,
    ];
}

/** The tag a request is filed under: the first one the operation names. */
function tagOf(operation: InteropOperation): string | undefined {
    return operation.http?.tags.find((tag) => tag.trim() !== '');
}

/** The tags that open a folder: the ones the document declares first, then the rest as they come. */
function tagsInOrder(document: InteropDocument): string[] {
    const used = new Set(
        document.operations.flatMap((operation) => {
            const tag = tagOf(operation);

            return tag === undefined ? [] : [tag];
        }),
    );
    const declared = (document.groups ?? []).flatMap((group) => group.path);

    return [...new Set([...declared.filter((tag) => used.has(tag)), ...used])];
}

function foldersOf(
    document: InteropDocument,
    collection: string,
    taken: TakenRoutes,
): Map<string, ImportResource> {
    const folders = new Map<string, ImportResource>();

    for (const tag of tagsInOrder(document)) {
        const description = document.groups?.find((group) => group.path[0] === tag)?.description;

        folders.set(tag, {
            place: 'folder',
            itemKind: null,
            route: claimRoute(taken, collection, tag, 'folder'),
            name: tag,
            fields: { name: tag, ...(description === undefined ? {} : { description }) },
            origin: { kind: 'openapi', sourceId: document.sourceId },
            degradations: [],
        });
    }

    return folders;
}

/** The folder a request is filed in; without a tag it goes straight inside the collection. */
function folderOf(
    operation: InteropOperation,
    folders: ReadonlyMap<string, ImportResource>,
): ImportResource | undefined {
    const tag = tagOf(operation);

    return tag === undefined ? undefined : folders.get(tag);
}

import {
    claimRoute,
    type ImportResource,
    type InteropDocument,
    type InteropOperation,
    TAG_SEPARATOR,
    type TakenRoutes,
    tagPathOf,
} from '@mandor/interop-core';
import type { ResponseExample } from '@mandor/schema';

/** The path of the folder a request is filed in: the one its first tag names; none, without one. */
export function folderTagOf(operation: InteropOperation): string {
    const tag = operation.http?.tags.find((each) => each.trim() !== '') ?? '';

    return tagPathOf(tag).join(TAG_SEPARATOR);
}

/**
 * The folders the tags of the operations open, each by the path that names it, parents first: a
 * tag `A / B` is the folder B inside A, with the doc the document gives each path.
 */
export function tagFoldersOf(
    document: InteropDocument,
    collection: string,
    taken: TakenRoutes,
    responses: ReadonlyMap<string, ResponseExample[]> = new Map(),
): Map<string, ImportResource> {
    const folders = new Map<string, ImportResource>();
    const docs = docsOf(document);

    for (const tag of tagsInOrder(document, docs)) {
        const names = tagPathOf(tag);
        let parent = collection;

        for (const [at, name] of names.entries()) {
            const path = names.slice(0, at + 1).join(TAG_SEPARATOR);
            const folder =
                folders.get(path) ??
                folderResource(
                    claimRoute(taken, parent, name, 'folder'),
                    { name, description: docs.get(path), responses: responses.get(path) },
                    { kind: 'openapi', sourceId: document.sourceId },
                );

            folders.set(path, folder);
            parent = folder.route;
        }
    }

    return folders;
}

/** The doc the root of the document gives each tag path it lists, in its order. */
function docsOf(document: InteropDocument): Map<string, string | undefined> {
    return new Map(
        (document.groups ?? []).map(({ path, description }) => [
            tagPathOf(path.join(TAG_SEPARATOR)).join(TAG_SEPARATOR),
            description,
        ]),
    );
}

/**
 * The tag paths that open a folder: the declared ones that lead to a request first, then the rest
 * as the operations bring them.
 */
function tagsInOrder(document: InteropDocument, docs: ReadonlyMap<string, unknown>): string[] {
    const used = [...new Set(document.operations.map(folderTagOf))].filter((tag) => tag !== '');
    const declared = [...docs.keys()].filter((path) =>
        used.some((tag) => tag === path || tag.startsWith(`${path}${TAG_SEPARATOR}`)),
    );

    return [...new Set([...declared, ...used])];
}

function folderResource(
    route: string,
    said: {
        name: string;
        description: string | undefined;
        responses?: ResponseExample[] | undefined;
    },
    origin: ImportResource['origin'],
): ImportResource {
    const { name, description, responses } = said;

    return {
        place: 'folder',
        itemKind: null,
        route,
        name,
        fields: {
            name,
            ...(description === undefined ? {} : { description }),
            ...(responses === undefined ? {} : { responses }),
        },
        origin,
        degradations: [],
    };
}

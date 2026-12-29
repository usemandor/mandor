import type { CollectionNode } from '@mandor/schema';

import type { AddressTarget } from '../address/address-targets.js';
import { APP_OF_KIND, type AppName } from '../repos/app-names.js';

/** A collection, folder or request as `ls` gives it; `id` is what `mandor run --id` takes. */
export type ListedNode = {
    id: string;
    name: string;
    kind: CollectionNode['kind'];
    itemKind?: string;
    mark?: string;
    /** `incoming` for a saved message the server sends. */
    direction?: 'incoming';
    /** The tags a request wears, what `mandor run --tags` picks it by; absent when it wears none. */
    tags?: string[];
    children?: ListedNode[];
};

/** A workspace as `ls` gives it, with the app it belongs to, its collections and its components. */
export type ListedWorkspace = {
    id: string;
    name: string;
    app: AppName;
    collections: ListedNode[];
    /** The names a `$ref` calls them by; absent when it has none. */
    models?: string[];
    /** The names of its shared responses; absent when it has none. */
    responses?: string[];
};

/** The workspaces of one origin, of both apps. */
export type ListedOrigin = { origin: string; workspaces: ListedWorkspace[] };

function listedNode(workspaceId: string, node: CollectionNode): ListedNode {
    const base = { id: `${workspaceId}/${node.path}`, name: node.name, kind: node.kind };

    if ('children' in node) {
        return { ...base, children: node.children.map((child) => listedNode(workspaceId, child)) };
    }

    return {
        ...base,
        itemKind: node.itemKind,
        ...(node.mark === undefined ? {} : { mark: node.mark }),
        ...(node.direction === undefined ? {} : { direction: node.direction }),
        ...(node.tags.length === 0 ? {} : { tags: node.tags }),
    };
}

function listedWorkspace({
    found,
    places,
    models = [],
    responses = [],
}: AddressTarget): ListedWorkspace {
    const { id, name, kind } = found.workspace;

    return {
        id,
        name,
        app: APP_OF_KIND[kind],
        collections: places.flatMap((place) => place.nodes).map((node) => listedNode(id, node)),
        ...(models.length === 0 ? {} : { models }),
        ...(responses.length === 0 ? {} : { responses }),
    };
}

/** What an address reaches, by origin: a workspace it reaches nothing in is left out. */
export function listingOf(targets: readonly AddressTarget[]): ListedOrigin[] {
    const origins = new Map<string, ListedWorkspace[]>();

    for (const target of targets.filter(({ places }) => places.length > 0)) {
        const { origin } = target.found.repo;

        origins.set(origin, [...(origins.get(origin) ?? []), listedWorkspace(target)]);
    }

    return [...origins].map(([origin, workspaces]) => ({ origin, workspaces }));
}

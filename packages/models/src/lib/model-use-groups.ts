import type { ModelUsed } from '@mandor/ipc';
import type { ChangedEntity, CollectionNode } from '@mandor/schema';

import { callersOf } from './callers-of.js';
import { schemaValue } from './schema-value.js';
import { whereOfUse, type UsePlace } from './where-of-use.js';

/** What a press on a use opens. */
export type UseTarget =
    | {
          kind: 'item';
          path: string;
          itemKind: string | undefined;
          section: string | undefined;
      }
    | { kind: 'folder'; path: string; section: string | undefined }
    | { kind: 'connection'; id: string }
    | { kind: 'model'; name: string };

/** One thing that uses the model, with every place in it. */
export type UseLine = {
    key: string;
    name: string;
    mark: string | undefined;
    places: UsePlace[];
    /** The fields of another model that call this one. */
    fields: string[];
    target: UseTarget;
};

export type UseGroup = {
    key: string;
    kind: 'collection' | 'connections' | 'models';
    /** The name of the collection; the other groups are named by the window. */
    title: string;
    lines: UseLine[];
};

/** What the uses are read against: the collections, and the schemas of the models. */
export type UseFacts = {
    tree: readonly CollectionNode[];
    schemas: ReadonlyMap<string, string>;
    /** The model whose uses these are. */
    model: string;
    /** What a kind of item wears when its file writes no mark. */
    marks?: Readonly<Record<string, string>> | undefined;
};

function nodeAt(nodes: readonly CollectionNode[], path: string): CollectionNode | undefined {
    for (const node of nodes) {
        if (node.path === path) {
            return node;
        }

        const below = 'children' in node ? nodeAt(node.children, path) : undefined;

        if (below !== undefined) {
            return below;
        }
    }

    return undefined;
}

type Placed = { group: Omit<UseGroup, 'lines'>; line: UseLine };
type Of<Area> = Extract<ChangedEntity, { area: Area }>;

/** The collection an item is in, which is what its uses are listed under. */
function collectionOf(tree: readonly CollectionNode[], path: string): Placed['group'] {
    const top = tree.find((each) => each.path === path.split('/')[0]);

    return { key: `c:${top?.path ?? ''}`, kind: 'collection', title: top?.name ?? '' };
}

/**
 * A thing of a collection opens on the first part of it that calls the model and has a section of
 * its own. A collection or a folder, which calls it from a script, has a tab of its own.
 */
function collectionTarget(
    path: string,
    node: CollectionNode | undefined,
    places: UsePlace[],
): UseTarget {
    const section = places.find((place) => place.section !== undefined)?.section;

    if (node !== undefined && 'children' in node) {
        return { kind: 'folder', path, section };
    }

    return { kind: 'item', path, itemKind: node?.itemKind, section };
}

/** The word a thing of a collection wears: the one its file writes, or the one of its kind. */
function markOf(node: CollectionNode | undefined, facts: UseFacts): string | undefined {
    if (node?.kind !== 'item') {
        return undefined;
    }

    return node.mark ?? facts.marks?.[node.itemKind];
}

function itemUse(use: ModelUsed, entity: Of<'collections'>, facts: UseFacts): Placed {
    const node = nodeAt(facts.tree, entity.path);
    const places = use.at.map(whereOfUse);

    return {
        group: collectionOf(facts.tree, entity.path),
        line: {
            key: `c:${entity.path}`,
            name: node?.name ?? use.name,
            mark: markOf(node, facts),
            places,
            fields: [],
            target: collectionTarget(entity.path, node, places),
        },
    };
}

function connectionUse(use: ModelUsed, entity: Of<'connection'>): Placed {
    return {
        group: { key: 'connections', kind: 'connections', title: '' },
        line: {
            key: `n:${entity.id}`,
            name: use.name,
            mark: undefined,
            places: use.at.map(whereOfUse),
            fields: [],
            target: { kind: 'connection', id: entity.id },
        },
    };
}

function modelUse(_use: ModelUsed, entity: Of<'model'>, facts: UseFacts): Placed {
    const read = schemaValue(facts.schemas.get(entity.name) ?? '');

    return {
        group: { key: 'models', kind: 'models', title: '' },
        line: {
            key: `m:${entity.name}`,
            name: entity.name,
            mark: undefined,
            places: [],
            fields: callersOf(read?.value, facts.model),
            target: { kind: 'model', name: entity.name },
        },
    };
}

type Placer<Area extends ChangedEntity['area']> = (
    use: ModelUsed,
    entity: Of<Area>,
    facts: UseFacts,
) => Placed;

/** What a use of each area reads as; an area not named here is not listed. */
const PLACERS: { [Area in ChangedEntity['area']]?: Placer<Area> } = {
    collections: itemUse,
    connection: connectionUse,
    model: modelUse,
};

function placed(use: ModelUsed, facts: UseFacts): Placed | undefined {
    const place = PLACERS[use.entity.area] as Placer<ChangedEntity['area']> | undefined;

    return place?.(use, use.entity, facts);
}

/** A thing whose calls a rename rewrites and whose scripts it leaves comes twice: one line. */
function addTo(group: UseGroup, line: UseLine): void {
    const known = group.lines.find((each) => each.key === line.key);

    if (known === undefined) {
        group.lines.push(line);

        return;
    }

    known.places = [...known.places, ...line.places];
}

/** The uses of a model by what holds them: each collection, the connections, the other models. */
export function modelUseGroups(uses: readonly ModelUsed[], facts: UseFacts): UseGroup[] {
    const groups = new Map<string, UseGroup>();

    for (const use of uses) {
        const found = placed(use, facts);

        if (found !== undefined) {
            const group = groups.get(found.group.key) ?? { ...found.group, lines: [] };

            groups.set(group.key, group);
            addTo(group, found.line);
        }
    }

    return [...groups.values()];
}

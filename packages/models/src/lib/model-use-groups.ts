import type { ModelUsed } from '@mandor/ipc';
import type { ChangedEntity, CollectionNode } from '@mandor/schema';

import { callersOf } from './callers-of.js';
import { schemaValue } from './schema-value.js';
import { whereOfUse, type UsePlace } from './where-of-use.js';

/** What a press on a use opens. */
export type UseTarget =
    | { kind: 'item'; path: string; itemKind: string | undefined }
    | { kind: 'folder'; path: string }
    | { kind: 'connection'; id: string }
    | { kind: 'model'; name: string }
    | { kind: 'response'; name: string };

/** One thing that uses the model, with every place in it. */
export type UseLine = {
    key: string;
    name: string;
    mark: string | undefined;
    places: UsePlace[];
    target: UseTarget;
};

export type UseGroup = {
    key: string;
    kind: 'collection' | 'connections' | 'models' | 'responses';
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

/** A collection or a folder, which may call a model itself, has a tab of its own. */
function collectionTarget(path: string, node: CollectionNode | undefined): UseTarget {
    if (node !== undefined && 'children' in node) {
        return { kind: 'folder', path };
    }

    return { kind: 'item', path, itemKind: node?.itemKind };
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

    return {
        group: collectionOf(facts.tree, entity.path),
        line: {
            key: `c:${entity.path}`,
            name: node?.name ?? use.name,
            mark: markOf(node, facts),
            places: use.at.map(whereOfUse),
            target: collectionTarget(entity.path, node),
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
            target: { kind: 'connection', id: entity.id },
        },
    };
}

/** The fields of another model that call this one; a call outside any field is one place. */
function fieldPlaces(schema: string, model: string): UsePlace[] {
    const fields = callersOf(schemaValue(schema)?.value, model);

    if (fields.length === 0) {
        return [{ word: undefined, name: '', spot: { part: 'schema' } }];
    }

    return fields.map((field) => ({
        word: 'whereField',
        name: field,
        spot: { part: 'schema', after: field },
    }));
}

function modelUse(_use: ModelUsed, entity: Of<'model'>, facts: UseFacts): Placed {
    return {
        group: { key: 'models', kind: 'models', title: '' },
        line: {
            key: `m:${entity.name}`,
            name: entity.name,
            mark: undefined,
            places: fieldPlaces(facts.schemas.get(entity.name) ?? '', facts.model),
            target: { kind: 'model', name: entity.name },
        },
    };
}

/** A shared response calls a model from its schema, or names one in what it answers. */
function responseUse(use: ModelUsed, entity: Of<'response'>): Placed {
    return {
        group: { key: 'responses', kind: 'responses', title: '' },
        line: {
            key: `r:${entity.name}`,
            name: entity.name,
            mark: undefined,
            places: use.at.map(whereOfUse),
            target: { kind: 'response', name: entity.name },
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
    response: responseUse,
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

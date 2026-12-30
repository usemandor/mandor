import {
    schemaComponents,
    type WorkspaceData,
    type WorkspaceFolderNode,
    type WorkspaceFolderSettings,
} from '@mandor/interop-core';
import type { CollectionItem } from '@mandor/schema';

type PlacedLevel = { name: string; settings: WorkspaceFolderSettings };

type PlacedItem = CollectionItem & { at: string; position: number };

/**
 * What a workspace holds that a specification has no place for: the collections say the rest.
 * `authMovedDown` is no content, only where the export found the auth of its collection.
 */
const NOT_COMPARED = new Set(['authMovedDown', 'collections', 'description']);

/**
 * The tables of rows of a request a document keeps as parameters, each with what its rows say of
 * being required that a row that says nothing says as well: a query or header row that is not
 * required, and every path row, which a document always asks for.
 */
const IMPLIED_REQUIRED: Readonly<Record<string, (required: unknown) => boolean>> = {
    query: (required) => required === false,
    headers: (required) => required === false,
    pathParams: () => true,
};

/** Every level under this one, itself first, each by the names from the top that lead to it. */
function levelsOf(level: WorkspaceFolderNode, above: string): PlacedLevel[] {
    const name = above === '' ? level.name : `${above}/${level.name}`;

    return [
        { name, settings: level.settings },
        ...level.folders.flatMap((folder) => levelsOf(folder, name)),
    ];
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A row that says what its table implies says what a row that says nothing says. */
function rowWithoutImplied(row: unknown, implied: (required: unknown) => boolean): unknown {
    if (!isRecord(row) || !('required' in row) || !implied(row['required'])) {
        return row;
    }

    return Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'required'));
}

function bodyWithoutImplied(body: Record<string, unknown>): Record<string, unknown> {
    const tables = Object.entries(IMPLIED_REQUIRED).flatMap(([table, implied]) => {
        const rows = body[table];

        return Array.isArray(rows)
            ? [[table, rows.map((row) => rowWithoutImplied(row, implied))] as const]
            : [];
    });

    return { ...body, ...Object.fromEntries(tables) };
}

/** Every item under this level, wherever it hangs, each with the level that holds it and its place there. */
function itemsOf(level: WorkspaceFolderNode, above: string): PlacedItem[] {
    const at = above === '' ? level.name : `${above}/${level.name}`;

    return [
        ...level.items.map((item, position) => ({
            ...item,
            body: bodyWithoutImplied(item.body),
            at,
            position,
        })),
        ...level.folders.flatMap((folder) => itemsOf(folder, at)),
    ];
}

/**
 * A workspace laid out the way a specification keeps it: no tree, each level by the names that
 * lead to it and each item by its own, with the level that holds it, and the place it has there,
 * as two more fields. A document writes a collection as the operations that carry its folder as
 * a tag, so a level that stays, one that goes and an item that changes level are each one
 * difference, and what an item says of itself is compared whatever level it ended in. The items
 * go by name, not by the order the walk found them, which is the document's to choose. A model
 * is the component a document keeps it as: by its name, with no folder, and what it says as JSON.
 */
export function placedByName(
    data: WorkspaceData,
): Record<string, unknown> & { levels: PlacedLevel[]; items: PlacedItem[] } {
    const rest = Object.entries(data).filter(([key]) => !NOT_COMPARED.has(key));

    return {
        ...Object.fromEntries(rest),
        models: schemaComponents(data.models).components(),
        levels: data.collections.flatMap((collection) => levelsOf(collection, '')),
        items: data.collections
            .flatMap((collection) => itemsOf(collection, ''))
            .toSorted((a, b) => a.name.localeCompare(b.name)),
    };
}

import { isModelName } from '@mandor/schema';

import { childrenInOrder } from './children-in-order.js';
import { collectionId, connectionId, folderId, itemId } from './outline-ids.js';
import type { OutlineNode } from './outline-node.js';
import type { UnkeptLevels } from './unkept-parts.js';
import { withTakenResponses } from './with-taken-responses.js';
import type { WorkspaceData, WorkspaceFolderNode } from './workspace-data.js';
import { modelsCalledBy } from './workspace-models.js';

/**
 * What writes a call to a model: a request, a message, a level or a connection by its names from
 * the top down, or another model.
 */
export type ModelCaller = { path: string[]; model?: true | undefined };

/** A model the document points at and the workspace does not have, with what points at it. */
export type MissingModel = { name: string; callers: ModelCaller[] };

/** One thing that may call models: where it is told from, and what it holds. */
type Holder = ModelCaller & { held: unknown };

/** What the walk reads besides the level: the ids that stay out, and where the responses are. */
type Walk = { barred: ReadonlySet<string>; taken: boolean };

function barredIn(nodes: readonly OutlineNode[]): string[] {
    return nodes.flatMap((node) => [
        ...(node.reason === undefined ? [] : [node.id]),
        ...barredIn(node.children),
    ]);
}

/** What a level and everything under it holds, but what does not leave. */
function levelHolders(
    id: string,
    level: WorkspaceFolderNode,
    path: string[],
    walk: Walk,
): Holder[] {
    // The responses a request takes from a level are read on the request, where they are written.
    const settings = walk.taken ? { ...level.settings, responses: [] } : level.settings;
    const under = childrenInOrder<Holder[]>(level, {
        folder: (folder, index) => [
            levelHolders(folderId(id, index), folder, [...path, folder.name], walk),
        ],
        item: (item, index) => [
            walk.barred.has(itemId(id, index)) ? [] : [{ path: [...path, item.name], held: item }],
        ],
    });

    return [...(walk.barred.has(id) ? [] : [{ path, held: settings }]), ...under.flat()];
}

function holdersOf(data: WorkspaceData, walk: Walk): Holder[] {
    const connections = data.connections
        .filter((connection) => !walk.barred.has(connectionId(connection)))
        .map((connection) => ({ path: [connection.name], held: connection }));
    const collections = data.collections.flatMap((collection, index) =>
        levelHolders(collectionId(index), collection, [collection.name], walk),
    );
    const models = (data.models ?? []).map(({ name, schema }) => ({
        path: [name],
        model: true as const,
        held: { schema },
    }));

    return [...connections, ...collections, ...models];
}

/**
 * The models what leaves calls by name and nobody has, each with what calls it: a document that
 * writes a call as a reference would point at something that is not in it. `outline` says what
 * does not leave. A format that writes no models misses none.
 */
export function missingModelsOf(
    data: WorkspaceData,
    unkept: UnkeptLevels,
    outline: readonly OutlineNode[],
): MissingModel[] {
    if (unkept.namesModels !== true) {
        return [];
    }

    const taken = unkept.responsesOnRequests === true;
    const written = taken ? withTakenResponses(data) : data;
    const present = new Set((data.models ?? []).map((model) => model.name));
    const missing = new Map<string, ModelCaller[]>();

    for (const { held, ...caller } of holdersOf(written, {
        barred: new Set(barredIn(outline)),
        taken,
    })) {
        const names = new Set(modelsCalledBy(held).filter(isModelName));

        for (const name of [...names].filter((each) => !present.has(each))) {
            missing.set(name, [...(missing.get(name) ?? []), caller]);
        }
    }

    return [...missing].map(([name, callers]) => ({ name, callers }));
}

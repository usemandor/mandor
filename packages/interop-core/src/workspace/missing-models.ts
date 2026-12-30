import {
    type CollectionItem,
    effectiveItemMark,
    isModelName,
    namedResponses,
} from '@mandor/schema';

import { childrenInOrder } from './children-in-order.js';
import { collectionId, connectionId, folderId, itemId } from './outline-ids.js';
import type { OutlineNode } from './outline-node.js';
import type { UnkeptLevels } from './unkept-parts.js';
import type { WorkspaceData, WorkspaceFolderNode } from './workspace-data.js';
import { modelsCalledBy } from './workspace-models.js';

/**
 * What writes a call to a model: a request, a message, a level or a connection by its names from
 * the top down, another model or a shared response.
 */
export type ModelCaller = {
    path: string[];
    /** The method of the request that calls, which tells apart two of one name. */
    mark?: string | undefined;
    model?: true | undefined;
    response?: true | undefined;
};

/** A model the document points at and the workspace does not have, with what points at it. */
export type AbsentModel = { name: string; callers: ModelCaller[] };

/** One thing that may call by name: where it is told from, what it holds and, a request, itself. */
type Holder = ModelCaller & { held: unknown; item?: CollectionItem };

/** What the walk reads besides the level: the ids that stay out. */
type Walk = { barred: ReadonlySet<string> };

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
    const under = childrenInOrder<Holder[]>(level, {
        folder: (folder, index) => [
            levelHolders(folderId(id, index), folder, [...path, folder.name], walk),
        ],
        item: (item, index) => [
            walk.barred.has(itemId(id, index))
                ? []
                : [{ path: [...path, item.name], mark: effectiveItemMark(item), held: item, item }],
        ],
    });

    return [...(walk.barred.has(id) ? [] : [{ path, held: level.settings }]), ...under.flat()];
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

    const responses = (data.responses ?? []).map(({ name, schema }) => ({
        path: [name],
        response: true as const,
        held: { schema },
    }));

    return [...connections, ...collections, ...models, ...responses];
}

function callerOf({ path, mark, model, response }: Holder): ModelCaller {
    return {
        path,
        ...(mark !== undefined && { mark }),
        ...(model && { model }),
        ...(response && { response }),
    };
}

/** Each name a holder calls that is not present, with everyone that calls it. */
function absentFrom(
    holders: readonly Holder[],
    present: ReadonlySet<string>,
    called: (holder: Holder) => readonly string[],
): AbsentModel[] {
    const missing = new Map<string, ModelCaller[]>();

    for (const holder of holders) {
        const caller = callerOf(holder);

        for (const name of new Set(called(holder).filter((each) => !present.has(each)))) {
            missing.set(name, [...(missing.get(name) ?? []), caller]);
        }
    }

    return [...missing].map(([name, callers]) => ({ name, callers }));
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
): AbsentModel[] {
    if (unkept.namesModels !== true) {
        return [];
    }

    const present = new Set((data.models ?? []).map((model) => model.name));
    const holders = holdersOf(data, { barred: new Set(barredIn(outline)) });

    return absentFrom(holders, present, ({ held }) => modelsCalledBy(held).filter(isModelName));
}

/**
 * The shared responses what leaves calls and nobody has, each with the requests that call it:
 * where one is called there is no example to write.
 */
export function missingResponsesOf(
    data: WorkspaceData,
    outline: readonly OutlineNode[],
): AbsentModel[] {
    const present = new Set((data.responses ?? []).map((response) => response.name));
    const holders = holdersOf(data, { barred: new Set(barredIn(outline)) });

    return absentFrom(holders, present, ({ item }) =>
        item === undefined ? [] : namedResponses(item),
    );
}

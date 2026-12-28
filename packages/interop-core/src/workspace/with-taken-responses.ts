import {
    examplesApart,
    GRAPHQL_REQUEST_ITEM_KIND,
    parseSendableItem,
    REQUEST_ITEM_KIND,
    requestResponses,
    type CollectionItem,
    type ResponseExample,
    type ResponseLevel,
} from '@mandor/schema';

import type { InteropOperation } from '../ir/interop-document.js';
import type { WorkspaceData, WorkspaceFolderNode } from './workspace-data.js';

const SENDABLE: ReadonlySet<string> = new Set([REQUEST_ITEM_KIND, GRAPHQL_REQUEST_ITEM_KIND]);

/** The responses an item takes from its levels, the closest first. */
export function takenResponses(
    item: CollectionItem,
    levels: readonly ResponseLevel[],
): ResponseExample[] {
    const answered = levels.some(({ settings }) => (settings.responses ?? []).length > 0);

    if (!answered || !SENDABLE.has(item.kind)) {
        return [];
    }

    return requestResponses(levels, parseSendableItem(item)).flatMap(({ example, from }) =>
        from === null ? [] : [example],
    );
}

/** The item with those responses written after its own. */
export function withResponses(
    item: CollectionItem,
    taken: readonly ResponseExample[],
): CollectionItem {
    if (taken.length === 0) {
        return item;
    }

    const examples = [...ownExamplesOf(item), ...taken];

    return { ...item, body: { ...item.body, examples } };
}

function ownExamplesOf(item: CollectionItem): unknown[] {
    const own = item.body['examples'];

    return Array.isArray(own) ? (own as unknown[]) : [];
}

/**
 * The operation saying the name each response it takes from a level has up there, by status. Those
 * responses, the last of the operation, keep that name too: reading the item numbers them apart
 * from the request's own, and a document that writes them once would take the number with them.
 */
export function namedByLevel(
    operation: InteropOperation,
    taken: readonly ResponseExample[],
): InteropOperation {
    if (operation.http === undefined || taken.length === 0) {
        return operation;
    }

    // The first of a status names it, so the list is read backwards.
    const commonResponses = Object.fromEntries(
        taken.toReversed().map(({ status, name }) => [status, name]),
    );
    const { responses } = operation.http;
    const own = responses.length - taken.length;
    const named = responses.map((response, index) => {
        const up = taken[index - own];

        return up === undefined ? response : { ...response, name: up.name };
    });

    return { ...operation, http: { ...operation.http, responses: named, commonResponses } };
}

/** The item with those responses written after its own, every name apart. */
export function withResponsesApart(
    item: CollectionItem,
    taken: readonly ResponseExample[],
): CollectionItem {
    if (taken.length === 0) {
        return item;
    }

    const own = ownExamplesOf(item) as ResponseExample[];

    return withResponses(
        { ...item, body: { ...item.body, examples: [] } },
        examplesApart([...own, ...taken]),
    );
}

/** The level and all under it, `above` being the levels over it, the closest first. */
function levelTaking(
    level: WorkspaceFolderNode,
    above: readonly WorkspaceFolderNode[],
): WorkspaceFolderNode {
    const levels = [level, ...above];
    const settings = { ...level.settings };

    delete settings.responses;

    return {
        ...level,
        settings,
        folders: level.folders.map((folder) => levelTaking(folder, levels)),
        items: level.items.map((item) => withResponsesApart(item, takenResponses(item, levels))),
    };
}

/**
 * The workspace for a document with no place for the responses of a collection or a folder: each
 * request carries the ones it takes, as `requestResponses` reads them.
 */
export function withTakenResponses(data: WorkspaceData): WorkspaceData {
    return { ...data, collections: data.collections.map((each) => levelTaking(each, [])) };
}

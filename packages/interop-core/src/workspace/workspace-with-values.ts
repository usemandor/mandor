import type { CollectionItem, Connection, PlainVariable } from '@mandor/schema';

import { isRecord } from '../ir/is-record.js';
import { splitUrl } from './split-url.js';
import type { WorkspaceData, WorkspaceDoc, WorkspaceFolderNode } from './workspace-data.js';

/** Where a text stands in a workspace: what whoever writes values into it needs to know. */
type WrittenPlace = {
    /** The variables of each folder above it, the closest first. */
    folders: readonly (readonly PlainVariable[])[];
    /** The variables of its collection. */
    collection: readonly PlainVariable[];
    /** The environment a connection names, when the text is its own. */
    environmentId?: string | null | undefined;
};

/** The writer of the texts of one place. */
export type WriterAt = (place: WrittenPlace) => (text: string) => string;

type Write = (text: string) => string;

/** What no value is written into: scripts, the schemas of a payload and what names a thing. */
const AS_WRITTEN: ReadonlySet<string> = new Set(['meta', 'origin', 'schema', 'scripts']);

const NOWHERE: WrittenPlace = { folders: [], collection: [] };

/**
 * The workspace with every text a send or a connection carries written by `writerAt`: the
 * address, rows, bodies, auth and examples, and the words that say them, its docs and
 * descriptions. Scripts, schemas, the declared variables and what a request url carries before
 * its path stay as they are.
 */
export function workspaceWithValues(data: WorkspaceData, writerAt: WriterAt): WorkspaceData {
    const words = writerAt(placeOfWords(data.collections));

    return {
        ...data,
        valuesWritten: true,
        ...(data.description === undefined ? {} : { description: words(data.description) }),
        docs: data.docs.map((doc) => docWithValues(doc, words)),
        ...(data.auth === undefined ? {} : { auth: written(data.auth, writerAt(NOWHERE)) }),
        connections: data.connections.map((each) => connectionWithValues(each, writerAt)),
        collections: data.collections.map((each) => folderWithValues(each, writerAt, [])),
    };
}

/**
 * Where the words of the workspace as a whole stand. They belong to no collection, and where one
 * collection alone leaves they are about its requests: they read its variables.
 */
function placeOfWords([only, ...others]: readonly WorkspaceFolderNode[]): WrittenPlace {
    if (only === undefined || others.length > 0) {
        return NOWHERE;
    }

    return { ...NOWHERE, collection: only.settings.variables };
}

function docWithValues(doc: WorkspaceDoc, write: Write): WorkspaceDoc {
    return { ...doc, title: write(doc.title), text: write(doc.text), body: write(doc.body) };
}

function connectionWithValues(connection: Connection, writerAt: WriterAt): Connection {
    const write = writerAt({ ...NOWHERE, environmentId: connection.environmentId });

    return written(connection, write);
}

/** A folder, or a collection when nothing is above it: the last level of a chain is its collection. */
function folderWithValues(
    folder: WorkspaceFolderNode,
    writerAt: WriterAt,
    above: readonly WorkspaceFolderNode[],
): WorkspaceFolderNode {
    const levels = [folder, ...above];
    const [collection, ...folders] = [...levels]
        .reverse()
        .map(({ settings }) => settings.variables);
    const write = writerAt({ folders: folders.reverse(), collection: collection ?? [] });
    const { auth, description, headers } = folder.settings;

    return {
        ...folder,
        settings: {
            ...folder.settings,
            headers: written(headers, write),
            ...(description === undefined ? {} : { description: write(description) }),
            ...(auth === undefined ? {} : { auth: written(auth, write) }),
        },
        folders: folder.folders.map((child) => folderWithValues(child, writerAt, levels)),
        items: folder.items.map((item) => itemWithValues(item, write)),
    };
}

function itemWithValues(item: CollectionItem, write: Write): CollectionItem {
    const { url, ...rest } = item.body;
    const body = written(rest, write);

    return {
        ...item,
        body: typeof url === 'string' ? { ...body, url: writtenAfterHead(url, write) } : body,
    };
}

/**
 * The head is what the servers of a document are made of, with a value for each environment:
 * written here, the path of the base would move into every path and the servers would lose names.
 */
function writtenAfterHead(url: string, write: Write): string {
    const { head } = splitUrl(url);

    // Writing it anyway tells the names of the head that have no value to write.
    write(head);

    return `${head}${write(url.slice(head.length))}`;
}

/** The same shape with each string written: only texts change, so the type holds. */
function written<T>(value: T, write: Write): T {
    return rewritten(value, write) as T;
}

function rewritten(value: unknown, write: Write): unknown {
    if (typeof value === 'string') {
        return write(value);
    }

    if (Array.isArray(value)) {
        return value.map((each) => rewritten(each, write));
    }

    if (!isRecord(value)) {
        return value;
    }

    return Object.fromEntries(
        Object.entries(value).map(([key, each]) => [
            key,
            AS_WRITTEN.has(key) ? each : rewritten(each, write),
        ]),
    );
}

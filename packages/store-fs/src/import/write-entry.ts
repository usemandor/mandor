import type { ImportPlanEntry, ResourcePlace } from '@mandor/interop-core';
import { collectionPlace, itemBodyProblem, slugSchema, writtenItemFields } from '@mandor/schema';

import { holderOf } from '../collection/collection-level.js';
import { removeCollectionNode } from '../collection/remove-collection-node.js';
import { writeItem } from '../collection/write-item.js';
import { deleteConnection } from '../connection/delete-connection.js';
import { deleteComponent } from '../named-model/delete-component.js';
import { RootItemError } from '../collection/root-item-error.js';
import { deleteGrpcDefinition } from '../grpc-definition/delete-grpc-definition.js';
import { deleteSavedGraphqlSchema } from '../saved-graphql-schema/delete-saved-graphql-schema.js';
import { writeImportedWorkspace } from '../workspace/write-imported-workspace.js';
import { writeCollectionEntry } from './write-collection-entry.js';
import { writeConnectionEntry } from './write-connection-entry.js';
import { writeDocEntry } from './write-doc-entry.js';
import { writeEnvironmentEntry } from './write-environment-entry.js';
import { writeFolderEntry } from './write-folder-entry.js';
import { writeModelEntry } from './write-model-entry.js';
import { writeResponseEntry } from './write-response-entry.js';
import { writeGraphqlSchemaEntry } from './write-graphql-schema-entry.js';
import { writeGrpcDefinitionEntry } from './write-grpc-definition-entry.js';
import { writeWorkspaceEntry } from './write-workspace-entry.js';
import { writeGlobalsEntry } from './write-globals-entry.js';
import { type ImportedTrees, importedTrees } from './imported-trees.js';
import { ImportItemInvalidError } from './import-item-invalid-error.js';
import type { WritableEntry } from './writable-entry.js';

/**
 * Writes one accepted entry into the workspace. A folder lands on the route the mapper chose and
 * keeps its order if it was there; an item already there is edited inside its own document, so comments and
 * the keys Mandor does not understand survive the rewrite; a connection is updated in place, and
 * environments, notes, GraphQL schemas and the workspace file have writers of their own.
 */
export async function writeEntry(
    root: string,
    workspaceId: string,
    entry: WritableEntry,
    { overEdits = false, trees = importedTrees(root, workspaceId) }: WriteOptions = {},
): Promise<void> {
    await WRITERS[entry.place](root, workspaceId, entry, { overEdits, trees });
}

/** What the writes of one import share, and whether they go over what a person set. */
export type WriteOptions = { overEdits?: boolean; trees?: ImportedTrees };

type EntryWriter = (
    root: string,
    workspaceId: string,
    entry: WritableEntry,
    options: Required<WriteOptions>,
) => Promise<void>;

async function writeItemOf(root: string, workspaceId: string, entry: WritableEntry): Promise<void> {
    const resource = entry.resource;
    const { parent, name: id } = collectionPlace(entry.route);
    const name = resource.name;
    const kind = itemKindOf(entry);
    const { tags, body: fields } = tagsApart(resource.fields);
    const body = writtenItemFields(fields);
    const problem = itemBodyProblem(kind, body);

    // A plan built by hand skips the reader, so what is written is checked here, before anything is.
    if (problem !== undefined) {
        throw new ImportItemInvalidError(entry.route, problem);
    }

    // The plan already picked the id of the item: it is the last segment of its route.
    slugSchema.parse(id);

    if (holderOf(parent) === 'root') {
        throw new RootItemError(entry.route);
    }

    // One write, with all it says: its holder's order is written once, after all of them.
    await writeItem(root, workspaceId, entry.route, {
        kind,
        name,
        tags,
        origin: resource.origin,
        body,
    });
}

/** The tags a document gives an item belong to the item, beside its body and never inside it. */
function tagsApart(fields: Record<string, unknown>): {
    tags: string[];
    body: Record<string, unknown>;
} {
    const { tags, ...body } = fields;
    const named = Array.isArray(tags) ? tags.filter((tag) => typeof tag === 'string') : [];

    return { tags: named, body };
}

function itemKindOf(entry: WritableEntry): string {
    const kind = entry.resource.itemKind;

    if (kind === null) {
        throw new Error(`the item ${entry.route} names no kind`);
    }

    return kind;
}

/** The plan said the document no longer carries it, so it goes. */
export async function removeEntry(
    root: string,
    workspaceId: string,
    entry: ImportPlanEntry,
): Promise<void> {
    await REMOVERS[entry.place](root, workspaceId, entry.route);
}

/** The workspace file is never deleted: removing what an import wrote there empties it. */
async function emptyImportedWorkspace(root: string, workspaceId: string): Promise<void> {
    await writeImportedWorkspace(root, workspaceId, { auth: null }, null);
}

/** What is the person's or of the whole origin: no plan takes it away, and one that does is wrong. */
function neverRemoved(_root: string, _workspaceId: string, route: string): Promise<void> {
    return Promise.reject(new Error(`an import never removes ${route}`));
}

/** Who writes each place an import lands on. */
const WRITERS: Record<ResourcePlace, EntryWriter> = {
    collection: (root, ws, entry, { overEdits }) =>
        writeCollectionEntry(root, ws, entry, overEdits),
    connection: writeConnectionEntry,
    doc: (root, ws, entry, { trees }) => writeDocEntry(root, ws, entry, trees),
    environment: (root, ws, entry, { overEdits }) =>
        writeEnvironmentEntry(root, ws, entry, overEdits),
    folder: (root, ws, entry, { overEdits }) => writeFolderEntry(root, ws, entry, overEdits),
    globals: writeGlobalsEntry,
    'graphql-schema': writeGraphqlSchemaEntry,
    'grpc-definition': writeGrpcDefinitionEntry,
    item: writeItemOf,
    model: (root, ws, entry, { trees }) => writeModelEntry(root, ws, entry, trees),
    response: (root, ws, entry, { trees }) => writeResponseEntry(root, ws, entry, trees),
    workspace: writeWorkspaceEntry,
};

/** Who removes each place, by the route the plan names. */
const REMOVERS: Record<
    ResourcePlace,
    (root: string, workspaceId: string, route: string) => Promise<void>
> = {
    collection: removeCollectionNode,
    connection: deleteConnection,
    doc: neverRemoved,
    environment: neverRemoved,
    folder: removeCollectionNode,
    globals: neverRemoved,
    'graphql-schema': deleteSavedGraphqlSchema,
    'grpc-definition': deleteGrpcDefinition,
    item: removeCollectionNode,
    model: (root, ws, name) => deleteComponent(root, ws, { kind: 'model', name }),
    response: (root, ws, name) => deleteComponent(root, ws, { kind: 'response', name }),
    workspace: emptyImportedWorkspace,
};

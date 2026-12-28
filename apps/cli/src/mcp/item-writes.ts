import {
    childPath,
    type CollectionItem,
    effectiveItemKind,
    itemParentOf,
    newId,
    parseCollectionItem,
} from '@mandor/schema';
import { type WrittenWarnings, writtenNames, writtenWarnings } from '@mandor/runner';
import {
    createCollectionItem,
    editItem,
    itemFile,
    nodePlaces,
    readHashed,
    writeItem,
} from '@mandor/store-fs';
import { colonPathOfBraces, withRowsOfPath } from '@mandor/vars';
import type { z } from 'zod';

import type { AppName } from '../repos/app-names.js';
import { withoutAgentFiles } from './agent-files.js';
import { asRead } from './as-read.js';
import { withBlocksLaidOut, withPayloadLaidOut } from './body-layout.js';
import { newExamples } from './example-change.js';
import { withSchemasLaidOut } from './schema-layout.js';
import { withSimilarModels } from './similar-models.js';
import type { ExampleSent } from './example-inputs.js';
import type { McpContext } from './mcp-context.js';
import { assertGroup, findNode, nodeIdOf } from './node-place.js';
import { withoutRemoved } from './removed-fields.js';
import { validated } from './validated.js';
import { assertApp } from './workspace-app.js';
import { type Committed, writtenInRepo } from './written-in-repo.js';

/**
 * An item written: the id it goes by, the hash its next edit hands back and, only when there is
 * something to say, what is wrong with the schemas and examples it keeps and the variables its
 * request names that nothing defines.
 */
export type WrittenItem = { id: string; hash: string } & Committed &
    WrittenWarnings & { undefinedVariables?: string[] };

/** What a write has to say of what it left: the names nothing defines and what is wrong. */
async function toldOf(written: Parameters<typeof writtenNames>[0]) {
    const names = await writtenNames(written);

    const warnings = await writtenWarnings(written.item, written);

    return { ...names, ...(await withSimilarModels(warnings, written)) };
}

/** Where a new item goes and what it is, already checked: nothing is written for a bad one. */
export type NewItem = { app: AppName; parent: string; item: CollectionItem };

/**
 * Makes an item under a collection or folder, whole, in one commit. The id is drawn here, as the
 * app draws it, and the name is what a person reads.
 */
export async function createItem(context: McpContext, created: NewItem): Promise<WrittenItem> {
    const place = await findNode(context, created.parent);
    const { repo, workspace } = place.found;
    const id = newId();
    const path = childPath(place.path, id);
    const { item } = created;

    assertApp(place.found, created.app);

    const written = await writtenInRepo({
        repo,
        ended: context.ended,
        paths: nodePlaces(repo.root, workspace.id, path),
        change: () => ({ kind: 'create-item', name: item.name }),
        work: async () => {
            await assertGroup(place);
            await createCollectionItem(repo.root, workspace.id, place.path, {
                id,
                kind: item.kind,
                name: item.name,
            });
            await writeItem(repo.root, workspace.id, path, item);

            const { hash } = await readHashed(
                itemFile(repo.root, workspace.id, path),
                parseCollectionItem,
            );

            return { id: nodeIdOf(workspace.id, path), hash };
        },
    });

    const root = repo.root;
    const told = await toldOf({ root, workspaceId: workspace.id, parentPath: place.path, item });

    return { ...written, ...told };
}

/** An edit of an item: the hash of the read it was made from, and what the item becomes. */
export type ItemUpdate = {
    app: AppName;
    id: string;
    expectedHash: string;
    change: (item: CollectionItem) => CollectionItem;
};

/**
 * Edits an item that still says what the agent read, inside its own file, in one commit. A file
 * saved since is refused and stays as it was saved.
 */
export async function updateItem(context: McpContext, update: ItemUpdate): Promise<WrittenItem> {
    const place = await findNode(context, update.id);
    const { repo, workspace } = place.found;

    assertApp(place.found, update.app);

    let kept: Pick<CollectionItem, 'kind' | 'name' | 'body'> = { kind: '', name: '', body: {} };
    const written = await writtenInRepo({
        repo,
        ended: context.ended,
        paths: nodePlaces(repo.root, workspace.id, place.path),
        change: ({ name }) => ({ kind: 'update-item', name }),
        work: async () => {
            const edited = await asRead(update.id, () =>
                editItem(repo.root, workspace.id, place.path, {
                    expectedHash: update.expectedHash,
                    change: update.change,
                }),
            );

            kept = edited.value;

            return { id: place.id, hash: edited.hash, name: edited.value.name };
        },
    });

    const told = await toldOf({
        root: repo.root,
        workspaceId: workspace.id,
        parentPath: itemParentOf(place.path),
        item: kept,
    });

    return { ...written, ...told };
}

/** The kind with the article it takes, for a sentence an agent reads: «an operation», «a note». */
function withArticle(kind: string): string {
    return /^[aeiou]/.test(kind) ? `an ${kind}` : `a ${kind}`;
}

/**
 * Refuses an item of another kind than the tool writes: a message never becomes a request. The
 * kind is the one the item reads as, so a request an old file saved with a GraphQL body is a
 * GraphQL request here too.
 */
function assertKind(item: CollectionItem, kind: string, id: string): void {
    const read = effectiveItemKind(item.kind, item.body);

    if (read !== kind) {
        throw new Error(`"${id}" is ${withArticle(read)}, not ${withArticle(kind)}.`);
    }
}

/**
 * A kind of item as the tools that write it see it: the app it belongs to, the schema the app
 * checks its files with, and how its fields are read out of an item and written into one.
 */
export type WrittenKind<T extends { name: string }> = {
    app: AppName;
    kind: string;
    schema: z.ZodType<T>;
    parse: (item: CollectionItem) => T;
    bodyOf: (value: T) => CollectionItem['body'];
};

/** What an agent sends for an item: fields its schema checks, and the tags the item wears. */
type Sent = Record<string, unknown> & {
    tags?: string[] | undefined;
    url?: string | undefined;
    pathParams?: readonly { key: string }[] | undefined;
};

/** Keys a file keeps beside the fields of its kind: what an API document says of the operation. */
const DOCUMENT_KEYS = ['operationId', 'summary'] as const;

/** Those keys as sent, for the body of the item: `null` takes one away, unnamed keeps it. */
function documentKeysOf(sent: Sent): Record<string, unknown> {
    const named = DOCUMENT_KEYS.filter((key) => sent[key] !== undefined);

    return Object.fromEntries(named.map((key) => [key, sent[key] ?? undefined]));
}

/** The item what was sent makes over `base`, checked whole as the app checks its files. */
function itemOf<T extends { name: string }>(
    written: WrittenKind<T>,
    { tags, ...fields }: Sent,
    base: CollectionItem,
): CollectionItem {
    const value = validated(written.schema, withoutRemoved(fields), written.kind);
    const body = withoutAgentFiles(written.bodyOf(value), base.body);

    return {
        ...base,
        kind: written.kind,
        name: value.name,
        tags: tags ?? base.tags,
        body: { ...body, ...documentKeysOf(fields) },
    };
}

/** What an edit or a create may say beside the fields of the item. */
type Writing = { examples?: ExampleSent[] | undefined; keepFormat?: boolean | undefined };

/** A url sent with the braces of OpenAPI, in the notation the app keeps. */
function withColonPath<T extends Sent>(sent: T): T {
    return sent.url === undefined ? sent : { ...sent, url: colonPathOfBraces(sent.url) };
}

/** A url that is written gives each `:name` with no row an empty one, as the app does. */
function pathRowsOf({ url }: Sent, { pathParams = [] }: Sent): Sent {
    return url === undefined ? {} : { pathParams: withRowsOfPath(url, pathParams) };
}

/**
 * What was sent as it is kept: the path of its url in the notation of Mandor, schemas laid out,
 * and the JSON of bodies, variables and payloads too unless the write asks to keep them as they
 * came, as a signed body has to be.
 */
function asKept<T extends Sent>(sent: T, keepFormat: boolean | undefined, payloadType: unknown): T {
    const schemas = withSchemasLaidOut(withColonPath(sent));

    return keepFormat === true
        ? schemas
        : withPayloadLaidOut(withBlocksLaidOut(schemas), payloadType);
}

/** What a new item is made of: where it goes, its fields and, for a request, its examples. */
type Created = Sent & Writing & { parent: string };

/** Makes an item of a kind from what the agent sent, over a blank one. */
export async function createOfKind<T extends { name: string }>(
    context: McpContext,
    written: WrittenKind<T>,
    { parent, examples, keepFormat, ...fields }: Created,
): Promise<WrittenItem> {
    const blank = { kind: written.kind, name: '', tags: [], body: {} };
    const made = examples && { examples: newExamples(examples, written.kind) };
    const kept = asKept(fields, keepFormat, fields['payloadType']);
    const item = itemOf(written, { ...kept, ...pathRowsOf(kept, kept), ...made }, blank);

    return createItem(context, { app: written.app, parent, item });
}

/** What an edit is made of: the read it was made from, its fields and, for a request, its examples. */
type Changed = Sent & Writing & { id: string; expectedHash: string };

/**
 * An old file kept a schema per status beside its body, and its examples are read carrying them.
 * A list of examples sent whole takes the place of both, or the old key would give back what the
 * list no longer says.
 */
function withoutOldSchemas(next: CollectionItem, held: CollectionItem): CollectionItem {
    return Object.hasOwn(held.body, 'responseSchemas')
        ? { ...next, body: { ...next.body, responseSchemas: undefined } }
        : next;
}

/** Changes only the fields the agent sent, over what the item holds now, and of its kind only. */
export async function updateOfKind<T extends { name: string }>(
    context: McpContext,
    written: WrittenKind<T>,
    { id, expectedHash, examples, keepFormat, ...patch }: Changed,
): Promise<WrittenItem> {
    const made = examples && { examples: newExamples(examples, written.kind) };

    return updateItem(context, {
        app: written.app,
        id,
        expectedHash,
        change: (item) => {
            assertKind(item, written.kind, id);

            const held: Sent = { ...written.parse(item) };
            const type = patch['payloadType'] ?? held['payloadType'];
            const sent = asKept(patch, keepFormat, type);
            const fields = { ...held, ...sent, ...made };
            const next = itemOf(written, { ...fields, ...pathRowsOf(sent, fields) }, item);

            return made === undefined ? next : withoutOldSchemas(next, item);
        },
    });
}

import { z } from 'zod';

import { authConfigSchema } from '../auth/auth-config-schema.js';
import {
    itemBodySchemas,
    writtenExampleWith,
    writtenSettingsWith,
} from '../collection/item-bodies.js';
import { writtenEntrySchema } from '../named-response/shared-entry.js';
import { connectionAsWrittenSchema } from '../connection/connection-schema.js';
import { grpcDefinitionSchema } from '../grpc/grpc-definition.js';
import { docNameSchema } from '../doc/doc-name-schema.js';
import { environmentSchema } from '../environment/environment-schema.js';
import { plainVariableSchema } from '../environment/plain-variable-schema.js';
import { variableSchema } from '../environment/variable-schema.js';
import { writtenResponseHeaderSchema } from '../response/response-header.js';
import { entityNameSchema } from '../fields/entity-name-schema.js';
import { GRPC_MESSAGE_ITEM_KIND } from '../message/grpc-message-item-kind.js';
import { MESSAGE_ITEM_KIND } from '../message/message-item-kind.js';
import { MQTT_MESSAGE_ITEM_KIND } from '../message/mqtt-message-item-kind.js';
import { SOCKETIO_MESSAGE_ITEM_KIND } from '../message/socketio-message-item-kind.js';
import { STOMP_MESSAGE_ITEM_KIND } from '../message/stomp-message-item-kind.js';
import { OPERATION_ITEM_KIND } from '../operation/operation-item-kind.js';
import { GRAPHQL_REQUEST_ITEM_KIND } from '../request/graphql-request-item-kind.js';
import { GRPC_REQUEST_ITEM_KIND } from '../request/grpc-request-item-kind.js';
import { oldGraphqlBodySchema } from '../request/legacy-graphql-body.js';
import { REQUEST_ITEM_KIND } from '../request/request-item-kind.js';
import { requestBodySchema, requestLineSchema } from '../request/request-item-schema.js';
import { savedGraphqlSchemaSchema } from '../saved-graphql-schema/saved-graphql-schema.js';
import { requestScriptsSchema } from '../script/own-scripts-schema.js';
import { BUNDLE_FORMAT } from './bundle-format.js';
import { refuseRepeatedIds } from './unique-ids.js';
import { bundleModelSchema, bundleResponseSchema } from './workspace-bundle-schema.js';

/** An item of one kind: the envelope of the collection, and the body that kind keeps in a file. */
function itemOf<Kind extends string, Body extends z.ZodType>(kind: Kind, body: Body) {
    return z.object({
        kind: z.literal(kind),
        name: entityNameSchema,
        tags: z.array(entityNameSchema).default([]),
        body,
    });
}

/**
 * The body of a request as a file may hold it, in the request or in an example: one of today, or
 * the GraphQL one an older release wrote, which the import converts as the disk does.
 */
const writtenRequestBodySchema = z.discriminatedUnion('type', [
    ...requestBodySchema.options,
    oldGraphqlBodySchema,
]);

/** What an API document says of the operation a request is, kept beside what it sends. */
const operationFields = {
    summary: z
        .string()
        .optional()
        .meta({
            description:
                'The one line an API document says of this operation. Without it the document says ' +
                'the name of the request.',
        }),
    operationId: z
        .string()
        .optional()
        .meta({
            description:
                'What an API document calls this operation, one of a kind in it. Without it an export ' +
                'spells one from the method and the path.',
        }),
};

/** The examples here may name a shared response, and nothing of them is rewritten. */
const writtenSettings = writtenSettingsWith(
    writtenEntrySchema(writtenExampleWith(writtenRequestBodySchema)),
);

/**
 * The kinds of item each app opens, each with the schema its body is read with on the disk, the
 * old GraphQL body of a request included. The name travels in the envelope, so the body does not
 * carry it.
 */
const syncItemSchema = z.discriminatedUnion('kind', [
    itemOf(
        REQUEST_ITEM_KIND,
        itemBodySchemas[REQUEST_ITEM_KIND].extend({
            body: writtenRequestBodySchema.default({ type: 'none' }),
            ...writtenSettings,
            ...operationFields,
        }),
    ),
    itemOf(
        GRAPHQL_REQUEST_ITEM_KIND,
        itemBodySchemas[GRAPHQL_REQUEST_ITEM_KIND].extend({
            ...writtenSettings,
            ...operationFields,
        }),
    ),
    itemOf(
        GRPC_REQUEST_ITEM_KIND,
        itemBodySchemas[GRPC_REQUEST_ITEM_KIND].extend({
            ...writtenSettings,
            ...operationFields,
        }),
    ),
]);

const asyncItemSchema = z.discriminatedUnion('kind', [
    itemOf(MESSAGE_ITEM_KIND, itemBodySchemas[MESSAGE_ITEM_KIND]),
    itemOf(SOCKETIO_MESSAGE_ITEM_KIND, itemBodySchemas[SOCKETIO_MESSAGE_ITEM_KIND]),
    itemOf(OPERATION_ITEM_KIND, itemBodySchemas[OPERATION_ITEM_KIND]),
    itemOf(MQTT_MESSAGE_ITEM_KIND, itemBodySchemas[MQTT_MESSAGE_ITEM_KIND]),
    itemOf(STOMP_MESSAGE_ITEM_KIND, itemBodySchemas[STOMP_MESSAGE_ITEM_KIND]),
    itemOf(GRPC_MESSAGE_ITEM_KIND, itemBodySchemas[GRPC_MESSAGE_ITEM_KIND]),
]);

/** What a collection or a folder declares of itself, before what hangs from it. */
const folderFields = z.object({
    name: entityNameSchema,
    description: z.string().optional(),
    variables: z.array(plainVariableSchema).default([]),
    auth: authConfigSchema.optional(),
    headers: z.array(requestLineSchema).default([]),
    scripts: requestScriptsSchema.optional(),
    /** How folders and items mix, when a folder comes after an item. */
    sequence: z.array(z.enum(['folder', 'item'])).optional(),
});

type Folder<Item> = z.output<typeof folderFields> & { items: Item[]; folders: Folder<Item>[] };

type FolderInput<Item> = z.input<typeof folderFields> & {
    items?: Item[] | undefined;
    folders?: FolderInput<Item>[] | undefined;
};

/** A collection or a folder of one app: its items of that app, and the folders inside at any depth. */
function folderSchemaOf<Item extends z.ZodType>(
    item: Item,
): z.ZodType<Folder<z.output<Item>>, FolderInput<z.input<Item>>> {
    const folder: z.ZodType<Folder<z.output<Item>>, FolderInput<z.input<Item>>> = z.lazy(() =>
        folderFields.extend({
            items: z.array(item).default([]),
            folders: z.array(folder).default([]),
        }),
    );

    return folder;
}

/** A shared response as a person may write it, the headers in either form as they stand. */
const writtenResponseSchema = bundleResponseSchema.extend({
    headers: z.array(writtenResponseHeaderSchema).optional(),
});

/** What both apps write alike: all but their collections and, in Realtime, their connections. */
const sharedFields = {
    mandor: z.literal('workspace'),
    formatVersion: z.literal(BUNDLE_FORMAT),
    workspace: z.object({
        name: entityNameSchema,
        auth: authConfigSchema.optional(),
        variables: z.array(plainVariableSchema).default([]),
    }),
    environments: z.array(environmentSchema).default([]),
    globals: z.array(variableSchema).default([]),
    docs: z
        .array(
            z.object({
                name: docNameSchema,
                title: z.string().optional(),
                text: z.string(),
                folder: z.array(z.string().min(1)).optional(),
            }),
        )
        .default([]),
    models: z.array(bundleModelSchema).default([]),
    graphqlSchemas: z.array(savedGraphqlSchemaSchema).default([]),
};

const syncDocumentSchema = z
    .object({
        ...sharedFields,
        app: z.literal('sync'),
        // Only a request has answers to share.
        responses: z.array(writtenResponseSchema).default([]),
        grpcDefinitions: z.array(grpcDefinitionSchema).default([]),
        collections: z.array(folderSchemaOf(syncItemSchema)).default([]),
    })
    .superRefine(refuseRepeatedIds);

const asyncDocumentSchema = z
    .object({
        ...sharedFields,
        app: z.literal('async'),
        collections: z.array(folderSchemaOf(asyncItemSchema)).default([]),
        connections: z.array(connectionAsWrittenSchema).default([]),
    })
    .superRefine(refuseRepeatedIds);

/**
 * The workspace file of the current format, as someone who writes one has to meet it. Each app has
 * its own: the kinds of item it opens, the body of each as the disk reads it (a request may still
 * hold the GraphQL body of an older release), and, only in Realtime, its connections. The id of
 * an environment, a connection or a GraphQL schema and the name of a doc or a model are each one
 * file on disk, so two of one list may not share it, upper and lower case taken for the same. A key it
 * does not know is ignored, so a file of a later release of the same format still reads; a value
 * of another type, or an item of a kind the app does not open, is an error. It checks the shape
 * and changes none of it, and what a key may leave out keeps its default.
 */
export const workspaceDocumentSchema = z.discriminatedUnion('app', [
    syncDocumentSchema,
    asyncDocumentSchema,
]);

/** What a person or a program writes: every key that has a default may be left out. */
export type WorkspaceDocumentInput = z.input<typeof workspaceDocumentSchema>;

import { z } from 'zod';

import { authConfigSchema } from '../auth/auth-config-schema.js';
import { connectionSchema } from '../connection/connection-schema.js';
import { docNameSchema } from '../doc/doc-name-schema.js';
import { environmentSchema } from '../environment/environment-schema.js';
import { entityNameSchema } from '../fields/entity-name-schema.js';
import { slugSchema } from '../fields/slug-schema.js';
import { grpcDefinitionSchema } from '../grpc/grpc-definition.js';
import { savedGraphqlSchemaSchema } from '../saved-graphql-schema/saved-graphql-schema.js';
import { WORKSPACE_KINDS } from '../workspace/workspace-kinds.js';
import { plainVariableSchema } from '../environment/plain-variable-schema.js';
import { variableSchema } from '../environment/variable-schema.js';
import { modelNameSchema } from '../named-model/model-name-schema.js';
import { MODEL_NAME } from '../named-model/model-name.js';
import { responseContentSchema } from '../named-response/response-file.js';
import { isResponseName } from '../named-response/response-name.js';
import { requestLineSchema } from '../request/request-item-schema.js';
import { requestScriptsSchema } from '../script/own-scripts-schema.js';

/** An item as the bundle carries it: the envelope, and the body of its kind kept whole. */
const bundleItemSchema = z.object({
    kind: slugSchema,
    name: entityNameSchema,
    tags: z.array(entityNameSchema).default([]),
    body: z.record(z.string(), z.unknown()),
});

const bundleFolderFields = z.object({
    name: entityNameSchema,
    description: z.string().optional(),
    variables: z.array(plainVariableSchema).default([]),
    auth: authConfigSchema.optional(),
    headers: z.array(requestLineSchema).default([]),
    scripts: requestScriptsSchema.optional(),
    items: z.array(bundleItemSchema).default([]),
    /** How folders and items mix, when a folder comes after an item. */
    sequence: z.array(z.enum(['folder', 'item'])).optional(),
});

/**
 * A collection or a folder, one shape as on the disk: what it declares of itself, the folders
 * inside it at any depth and its items.
 */
type BundleFolder = z.infer<typeof bundleFolderFields> & { folders: BundleFolder[] };

const bundleFolderSchema: z.ZodType<BundleFolder> = z.lazy(() =>
    bundleFolderFields.extend({ folders: z.array(bundleFolderSchema).default([]) }),
);

/** `title` is missing from bundles made before docs carried one: the file name stands in then. */
const bundleDocSchema = z.object({
    name: docNameSchema,
    title: z.string().optional(),
    text: z.string(),
    /** The titles of the folders it is in, outermost first. */
    folder: z.array(z.string().min(1)).optional(),
});

/** A model as a file carries it: its name, its JSON Schema as written and where it is filed. */
export const bundleModelSchema = z.object({
    name: modelNameSchema,
    description: z.string().optional(),
    schema: z.string(),
    /** The titles of the folders it is in, outermost first. */
    folder: z.array(z.string().min(1)).optional(),
});

/** A shared response as a file carries it: its name, what it answers and where it is filed. */
export const bundleResponseSchema = responseContentSchema.omit({ origin: true }).extend({
    name: z.string().regex(MODEL_NAME).refine(isResponseName, { error: 'Not a response name' }),
    /** The titles of the folders it is in, outermost first. */
    folder: z.array(z.string().min(1)).optional(),
});

const bundleWorkspaceSchema = z.object({
    name: entityNameSchema,
    auth: authConfigSchema.optional(),
    variables: z.array(plainVariableSchema).default([]),
});

/**
 * A whole workspace as one file: its settings, environments, collections with their folders and
 * items, notes, models, GraphQL schemas, gRPC definitions and, in Realtime, connections. It is the native format of the exchange, so it
 * carries what the domain does and nothing of how a disk lays it out. `formatVersion` is the
 * one of the repo: a bundle of another version is refused whole instead of read in part.
 */
export const workspaceBundleSchema = z.object({
    mandor: z.literal('workspace'),
    formatVersion: z.number().int().positive(),
    app: z.enum(WORKSPACE_KINDS),
    workspace: bundleWorkspaceSchema,
    environments: z.array(environmentSchema).default([]),
    collections: z.array(bundleFolderSchema).default([]),
    // The globals of the origin, secrets blank: what a request resolves against when nothing else
    // names the variable.
    globals: z.array(variableSchema).default([]),
    docs: z.array(bundleDocSchema).default([]),
    models: z.array(bundleModelSchema).default([]),
    responses: z.array(bundleResponseSchema).default([]),
    connections: z.array(connectionSchema).default([]),
    graphqlSchemas: z.array(savedGraphqlSchemaSchema).default([]),
    grpcDefinitions: z.array(grpcDefinitionSchema).default([]),
});

export type WorkspaceBundle = z.infer<typeof workspaceBundleSchema>;

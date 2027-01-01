import type {
    ImportPlan,
    ImportResource,
    WorkspaceData,
    WorkspaceFolderNode,
    WorkspaceFolderSettings,
} from '@mandor/interop-core';
import {
    authConfigSchema,
    collectionItemFields,
    environmentSchema,
    folderSettingsSchema,
    parseCollectionItem,
    parseConnection,
    parseResponseFile,
    savedGraphqlSchemaSchema,
    variableSchema,
    type AuthConfig,
    type CollectionItem,
    type ConcreteAuth,
    type ResponseContent,
    withExamplesApart,
    withSharedResponses,
    grpcDefinitionSchema,
} from '@mandor/schema';
import { z } from 'zod';

const docFieldsSchema = z.object({ text: z.string(), folder: z.array(z.string()).optional() });

const modelFieldsSchema = z.object({
    schema: z.string(),
    description: z.string().optional(),
    folder: z.array(z.string()).optional(),
});

/** What each shared response answers, by its name. */
type Answers = ReadonlyMap<string, ResponseContent>;

const filedSchema = z.object({ folder: z.array(z.string()).optional() });

/** The folders a shared response is filed in, when it says any. */
function filedIn(fields: Record<string, unknown>): { folder?: string[] } {
    const { folder } = filedSchema.parse(fields);

    return folder === undefined ? {} : { folder };
}

/** The block a doc opens with to say its title, which is not what it says. */
const FRONT_MATTER = /^---\n[\s\S]*?\n---\n/u;

/** What the person accepted of the plan: an entry the app leaves out, or that stops on a conflict, writes nothing. */
function writtenBy(plan: ImportPlan): ImportResource[] {
    return plan.entries.flatMap(({ resource, selected }) =>
        resource !== null && selected ? [resource] : [],
    );
}

/** An auth that decides at its level; absent and `{ inherit: true }` both defer. */
function concreteOf(auth: AuthConfig | undefined): ConcreteAuth | undefined {
    return auth === undefined || 'inherit' in auth ? undefined : auth;
}

function settingsOf(file: z.infer<typeof folderSettingsSchema>): WorkspaceFolderSettings {
    const { description, variables, auth, headers, scripts } = file;

    return {
        ...(description === undefined ? {} : { description }),
        variables: variables ?? [],
        auth: concreteOf(auth),
        headers: headers ?? [],
        ...(scripts === undefined ? {} : { scripts }),
    };
}

/** The item as the tree reads it back from the file the import writes: the envelope apart from the body. */
function itemOf(resource: ImportResource, answers: Answers): CollectionItem {
    if (resource.itemKind === null) {
        throw new Error(`the item ${resource.route} names no kind`);
    }

    // The tags a document gives an item are the item's, beside its body, as the import writes them.
    const { tags, ...body } = resource.fields;
    const stored = parseCollectionItem(
        collectionItemFields({
            kind: resource.itemKind,
            name: resource.name,
            tags: Array.isArray(tags) ? tags.filter((tag) => typeof tag === 'string') : [],
            origin: resource.origin,
            body: withExamplesApart(body),
        }),
    );
    const item = { kind: stored.kind, name: stored.name, tags: stored.tags, body: stored.body };

    return withSharedResponses(item, answers);
}

/** The route of what holds a resource: everything before its last segment. */
function parentOf(route: string): string {
    return route.slice(0, Math.max(0, route.lastIndexOf('/')));
}

/** A collection or a folder, with what hangs from it in the arrangement the import gave it. */
function levelOf(
    level: ImportResource,
    below: readonly ImportResource[],
    answers: Answers,
): WorkspaceFolderNode {
    const children = below.filter((each) => parentOf(each.route) === level.route);
    const order = children.map((each): 'folder' | 'item' =>
        each.place === 'folder' ? 'folder' : 'item',
    );
    const firstItem = order.indexOf('item');

    return {
        name: level.name,
        settings: settingsOf(folderSettingsSchema.parse({ ...level.fields, name: level.name })),
        folders: children
            .filter((each) => each.place === 'folder')
            .map((each) => levelOf(each, below, answers)),
        items: children
            .filter((each) => each.place === 'item')
            .map((each) => itemOf(each, answers)),
        ...(firstItem !== -1 && firstItem < order.lastIndexOf('folder') ? { sequence: order } : {}),
    };
}

function placed(
    resources: readonly ImportResource[],
    place: ImportResource['place'],
): ImportResource[] {
    return resources.filter((resource) => resource.place === place);
}

/**
 * The workspace an import leaves, read the way the app reads it back from what it wrote: every
 * kind of resource through the schema its file is read with. The claim of the import that wrote
 * each one is not part of what a person has, and stays out.
 */
export function workspaceOfPlan(name: string, plan: ImportPlan): WorkspaceData {
    const written = writtenBy(plan);
    const below = written.filter(({ place }) => place === 'folder' || place === 'item');
    const models = placed(written, 'model').map(({ fields, route }) => ({
        name: route,
        ...modelFieldsSchema.parse(fields),
    }));
    const responses = placed(written, 'response').map(({ fields, route }) => ({
        name: route,
        ...parseResponseFile(fields),
        ...filedIn(fields),
    }));
    // What a request reads of one is its file, which does not say where it is filed.
    const answers: Answers = new Map(
        placed(written, 'response').map(({ fields, route }) => [route, parseResponseFile(fields)]),
    );

    const grpcDefinitions = placed(written, 'grpc-definition').map(({ fields, route }) =>
        grpcDefinitionSchema.parse({ ...fields, id: route }),
    );

    return {
        name,
        connections: placed(written, 'connection').map(({ fields, route }) =>
            parseConnection({ environmentId: null, headers: [], ...fields, id: route }),
        ),
        environments: placed(written, 'environment').map(({ fields, route }) =>
            environmentSchema.parse({ ...fields, id: route }),
        ),
        auth: concreteOf(
            authConfigSchema.optional().parse(placed(written, 'workspace')[0]?.fields['auth']),
        ),
        globals: placed(written, 'globals').flatMap(({ fields }) =>
            variableSchema.array().parse(fields['variables'] ?? []),
        ),
        docs: placed(written, 'doc').map(({ fields, name: title, route }) => {
            const { text, folder } = docFieldsSchema.parse(fields);
            const filed = folder === undefined ? {} : { folder };

            return { name: route, title, text, body: text.replace(FRONT_MATTER, ''), ...filed };
        }),
        collections: placed(written, 'collection').map((collection) =>
            levelOf(collection, below, answers),
        ),
        graphqlSchemas: placed(written, 'graphql-schema').map(({ fields, route }) =>
            savedGraphqlSchemaSchema.parse({ ...fields, id: route }),
        ),
        ...(grpcDefinitions.length > 0 && { grpcDefinitions }),
        ...(models.length > 0 && { models }),
        ...(responses.length > 0 && { responses }),
    };
}

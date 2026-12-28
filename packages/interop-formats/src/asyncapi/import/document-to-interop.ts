import type { AsyncAPIDocumentInterface } from '@asyncapi/parser';
import {
    degradation,
    componentModels,
    type Degradation,
    type InteropDocument,
    type InteropGroup,
    type InteropPayloadSchema,
    isRecord,
    nameOr,
    recordAt,
    type Schema,
} from '@mandor/interop-core';
import { loadSchemaToValue } from '@mandor/validate';

import { documentSourceId } from '../document/document-source-id.js';
import { domainOfTag } from '../document/group-tag.js';
import { isModelSchema, withPlainSchemas } from '../document/model-schemas.js';
import { plainSchema } from '../document/schema-format.js';
import { parameterNotes } from './channel-parameters.js';
import { channelsOf } from './map-channels.js';
import { securitySchemesOf } from './map-security.js';
import { operationsOf } from './map-operations.js';
import { serversOf } from './map-servers.js';
import { selfContainedSchemas } from './self-contained-schemas.js';
import { parseAsyncapiDocument } from '../document/parse-asyncapi-document.js';
import { unknownKeys } from '../document/unknown-keys.js';
import { wireOfOperation } from '../document/wire-of-operation.js';

const TOP_LEVEL_KNOWN = [
    'asyncapi',
    'info',
    'tags',
    'servers',
    'channels',
    'operations',
    'components',
];
const COMPONENTS_KNOWN = ['messages', 'securitySchemes', 'schemas'];

/**
 * An AsyncAPI document in, the shared intermediate model out. Everything the pipeline does next
 * — the plan, the apply — reads this and never learns which format it came from.
 */
export async function documentToInterop(text: string): Promise<InteropDocument> {
    // The samples of the items are written in the same turn they are placed: see `payloadOf`.
    await loadSchemaToValue();

    const { document, raw, declared } = await parseAsyncapiDocument(text);
    const schemes = securitySchemesOf(raw);
    const payloadSchemas: Record<string, InteropPayloadSchema> = {};
    const groups = groupsOf(document);
    const info = document.info();
    const name = nameOr(info.title(), 'AsyncAPI');
    const description = info.description();
    const servers = serversOf(document, raw, schemes);
    const channels = channelsOf(document, raw);
    const written = operationsOf(document, raw, schemes, payloadSchemas).map((operation) => ({
        ...operation,
        ...wireOfOperation(operation, { channels, servers }),
    }));
    const plain = withPlainSchemas(declared);
    const models = componentModels(plain, isModelSchema);
    const messages = selfContainedSchemas(
        { operations: written, payloadSchemas },
        { declared: plain, closed: models.closed },
    );
    const { operations } = messages;
    const named = models.models();

    return {
        name,
        ...(description === undefined ? {} : { description }),
        sourceId: documentSourceId(info.id(), name),
        servers,
        security: schemes,
        channels,
        operations,
        defaultSecurity: [],
        payloadSchemas: messages.payloadSchemas,
        ...(named.length === 0 ? {} : { models: named }),
        notes: [...parameterNotes(document), ...namespaceNotesOf({ channels, operations })],
        extras: extrasOf(raw, declared),
        ...(groups.length === 0 ? {} : { groups }),
    };
}

/**
 * The namespaces the events of the document travel in, one line each. The connection is what joins
 * one, not the message, so whoever imports has to write it there; the root one needs nothing.
 */
function namespaceNotesOf({
    channels,
    operations,
}: Pick<InteropDocument, 'channels' | 'operations'>): Degradation[] {
    const joined = new Set(
        operations.filter(({ event }) => event !== undefined).map(({ channel }) => channel),
    );

    return channels
        .filter(({ address, name }) => joined.has(name) && address !== '/')
        .map(({ address }) => degradation('namespaceOnConnection', { namespace: address }));
}

/**
 * What the tags of the document say of its groups: their doc. The parser reads them where each
 * version keeps them: at the root in 2.x, in `info` from 3 on. A tag with nothing to say is left out.
 */
function groupsOf(document: AsyncAPIDocumentInterface): InteropGroup[] {
    return document
        .info()
        .tags()
        .all()
        .flatMap((tag) => {
            const description = tag.description();

            return description === undefined
                ? []
                : [
                      {
                          path: [domainOfTag(tag.name()) ?? tag.name()],
                          description,
                          security: null,
                          scripts: [],
                          extras: {},
                      },
                  ];
        });
}

/**
 * What the document carried that no mapping claimed — top level and inside `components` alike,
 * with the schemas that are no model. The parser's annotations are never content and are gone
 * before anything here reaches disk.
 */
function extrasOf(raw: Schema, declared: Schema): Record<string, unknown> {
    const extras = unknownKeys(raw, TOP_LEVEL_KNOWN);
    const components = raw['components'];
    const leftover = isRecord(components) ? unknownKeys(components, COMPONENTS_KNOWN) : {};
    const unread = Object.entries(recordAt(recordAt(declared, 'components'), 'schemas')).filter(
        ([, said]) => !isModelSchema(plainSchema(said)),
    );

    if (unread.length > 0) {
        leftover['schemas'] = Object.fromEntries(unread);
    }

    if (Object.keys(leftover).length > 0) {
        extras['components'] = leftover;
    }

    return extras;
}

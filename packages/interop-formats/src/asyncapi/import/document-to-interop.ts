import type { AsyncAPIDocumentInterface } from '@asyncapi/parser';
import {
    degradation,
    type Degradation,
    type InteropDocument,
    type InteropGroup,
    type InteropOperation,
    type InteropPayloadSchema,
    isRecord,
    nameOr,
} from '@mandor/interop-core';

import { documentSourceId } from '../document/document-source-id.js';
import { domainOfTag } from '../document/group-tag.js';
import { channelsOf } from './map-channels.js';
import { securitySchemesOf } from './map-security.js';
import { operationsOf } from './map-operations.js';
import { serversOf } from './map-servers.js';
import { parseAsyncapiDocument } from '../document/parse-asyncapi-document.js';
import { nameSaid } from '../document/transport-beside.js';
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
const COMPONENTS_KNOWN = ['messages', 'securitySchemes'];

/**
 * An AsyncAPI document in, the shared intermediate model out. Everything the pipeline does next
 * — the plan, the apply — reads this and never learns which format it came from.
 */
export async function documentToInterop(text: string): Promise<InteropDocument> {
    const { document, raw } = await parseAsyncapiDocument(text);
    const schemes = securitySchemesOf(raw);
    const payloadSchemas: Record<string, InteropPayloadSchema> = {};
    const groups = groupsOf(document);
    const info = document.info();
    const name = nameOr(info.title(), 'AsyncAPI');
    const description = info.description();
    const servers = serversOf(document, raw, schemes);
    const channels = channelsOf(document, raw);
    const operations = operationsOf(document, raw, schemes, payloadSchemas).map((operation) => ({
        ...operation,
        ...wireOfOperation(operation, { channels, servers }),
    }));

    return {
        name,
        ...(description === undefined ? {} : { description }),
        sourceId: documentSourceId(info.id(), name),
        servers,
        security: schemes,
        channels,
        operations,
        defaultSecurity: [],
        payloadSchemas,
        notes: [...incomingNotesOf(operations), ...namespaceNotesOf({ channels, operations })],
        extras: extrasOf(raw),
        ...(groups.length === 0 ? {} : { groups }),
    };
}

/**
 * How many messages stay out because the server is who sends them: a collection holds what the
 * client sends, and a document that only listens to its server would enter empty without a word.
 */
function incomingNotesOf(operations: readonly InteropOperation[]): Degradation[] {
    const incoming = operations.filter(
        (operation) => operation.direction === 'incoming' && nameSaid(operation) === undefined,
    );

    return incoming.length === 0
        ? []
        : [degradation('incomingLeftOut', { count: String(incoming.length) })];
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
 * What the document carried that no mapping claimed — top level and inside `components` alike.
 * The parser's annotations are never content and are gone before anything here reaches disk.
 */
function extrasOf(raw: Record<string, unknown>): Record<string, unknown> {
    const extras = unknownKeys(raw, TOP_LEVEL_KNOWN);
    const components = raw['components'];
    const leftover = isRecord(components) ? unknownKeys(components, COMPONENTS_KNOWN) : {};

    if (Object.keys(leftover).length > 0) {
        extras['components'] = leftover;
    }

    return extras;
}

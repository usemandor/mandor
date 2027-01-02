import {
    type CollectionItem,
    currentItemOf,
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    hasOwnScripts,
    httpSendOf,
    MESSAGE_ITEM_KIND,
    MQTT_MESSAGE_ITEM_KIND,
    REQUEST_ITEM_KIND,
    requestItemBody,
    sendableItemOf,
    SOCKETIO_MESSAGE_ITEM_KIND,
    STOMP_MESSAGE_ITEM_KIND,
} from '@mandor/schema';
import { z } from 'zod';

import type { OutlineLoss } from './outline-kind.js';
import { detailLossesOf, lostDetailsOf } from './unkept-details.js';
import type { ModelSchemas } from './unkept-form-fields.js';
import {
    scriptsLossesOf,
    type LevelNote,
    type UnkeptLevels,
    type UnkeptOfRequest,
} from './unkept-parts.js';
import {
    messageLossesOf,
    mqttLossesOf,
    socketIoLossesOf,
    stompLossesOf,
} from './unkept-of-message.js';

/**
 * What a row needs to know of a request. A request that does not read is not the outline's to
 * refuse, so what cannot be read counts as not held.
 */
const requestPartsSchema = z.object({
    url: z.string().default('').catch(''),
    body: z.looseObject({ type: z.string() }).default({ type: 'none' }).catch({ type: 'none' }),
    bodySchema: z.string().default('').catch(''),
    responseSchemas: z.record(z.string(), z.unknown()).default({}).catch({}),
    examples: z
        .array(z.object({ schema: z.string().default('').catch('') }).catch({ schema: '' }))
        .default([])
        .catch([]),
    settings: z.record(z.string(), z.unknown()).default({}).catch({}),
    scripts: z.record(z.string(), z.unknown()).default({}).catch({}),
    auth: z.record(z.string(), z.unknown()).default({}).catch({}),
});

function settingsLossOf(settings: Record<string, unknown>, unkept: UnkeptLevels): OutlineLoss[] {
    const kept = unkept.request?.settingsKept;

    if (kept === undefined) {
        return [];
    }

    const held = Object.entries(settings).filter(([, value]) => value !== undefined);

    return held.some(([key]) => !kept.some((name) => name === key)) ? ['settingsDropped'] : [];
}

/** Whether the request holds a JSON Schema, of its body or of any answer. */
function holdsSchemas(parts: z.output<typeof requestPartsSchema>): boolean {
    return (
        parts.bodySchema !== '' ||
        Object.keys(parts.responseSchemas).length > 0 ||
        parts.examples.some(({ schema }) => schema !== '')
    );
}

function exampleLossesOf(
    parts: z.output<typeof requestPartsSchema>,
    unkept: UnkeptLevels,
): (OutlineLoss | undefined)[] {
    if (parts.examples.length === 0) {
        return [];
    }

    return [unkept.request?.examples, ...graphqlLossOf(parts, unkept)];
}

/** What a gRPC block says about how it is called, which a format may have no field for. */
const grpcCallSchema = z.object({
    definition: z.string().optional(),
    authority: z.string().optional(),
    deadlineMs: z.number().optional(),
    connectTimeoutMs: z.number().optional(),
    includeDefaults: z.boolean().optional(),
    keepaliveMs: z.number().optional(),
});

/** Whether the request says an auth of its own. */
function hasOwnAuth(auth: Record<string, unknown>): boolean {
    return typeof auth['type'] === 'string' && auth['type'] !== 'none';
}

/** What a gRPC request loses of its own: contract, settings, examples, auth and scripts. */
function grpcLossesOf(
    { body, examples, auth, scripts }: z.output<typeof requestPartsSchema>,
    unkept: UnkeptLevels,
): (OutlineLoss | undefined)[] {
    const lost = unkept.request?.grpc;

    if (body.type !== 'grpc' || lost === undefined) {
        return [];
    }

    const { definition, ...settings } = grpcCallSchema.parse(body);

    return [
        ...(examples.length === 0 ? [] : [lost.examples]),
        ...(definition === undefined ? [] : [lost.definition]),
        ...(Object.keys(settings).length === 0 ? [] : [lost.settings]),
        ...(hasOwnAuth(auth) ? [lost.auth] : []),
        ...(hasOwnScripts(scripts) ? [lost.scripts] : []),
    ];
}

function graphqlLossOf(
    { body }: z.output<typeof requestPartsSchema>,
    unkept: UnkeptLevels,
): (OutlineLoss | undefined)[] {
    if (body.type !== 'graphql') {
        return [];
    }

    return [unkept.request?.graphqlExamples];
}

/**
 * The body a request leaves with: a gRPC request, a GraphQL one, or an old request with a GraphQL
 * body sent by POST, says what it loses as the POST it sends. Any other reads as the item holds
 * it now.
 */
export function sentBodyOf(item: CollectionItem): Record<string, unknown> {
    const { kind, fields } = currentItemOf(item.kind, item.body);
    const sendable =
        kind === GRAPHQL_REQUEST_ITEM_KIND || kind === GRPC_REQUEST_ITEM_KIND
            ? sendableItemOf(kind, { ...fields, name: item.name })
            : undefined;

    return sendable === undefined ? fields : requestItemBody(httpSendOf(sendable));
}

/** Whether the url starts with something before its path: a variable, or a scheme and a host. */
function hasBase(url: string): boolean {
    return url !== '' && !url.startsWith('/');
}

/** What a format loses of a request for the type of its body: only a GraphQL one is written as another. */
const BODY_LOSSES = new Map([['graphql', (request: UnkeptOfRequest) => request.graphqlAsHttp]]);

function bodyLossOf(type: string, request: UnkeptOfRequest | undefined): OutlineLoss | undefined {
    return request === undefined ? undefined : BODY_LOSSES.get(type)?.(request);
}

function requestLossesOf(
    item: CollectionItem,
    unkept: UnkeptLevels,
    models?: ModelSchemas,
): (OutlineLoss | undefined)[] {
    const parts = requestPartsSchema.parse(sentBodyOf(item));
    const { settings, scripts } = parts;
    const { fields } = currentItemOf(item.kind, item.body);

    return [
        ...(item.tags.length > 0 ? [unkept.request?.tags] : []),
        ...(hasBase(parts.url) ? [unkept.request?.baseUrl] : []),
        bodyLossOf(parts.body.type, unkept.request),
        ...exampleLossesOf(parts, unkept),
        ...grpcLossesOf(parts, unkept),
        ...(holdsSchemas(parts) ? [unkept.request?.schemas] : []),
        ...settingsLossOf(settings, unkept),
        ...scriptsLossesOf(scripts, unkept),
        ...detailLossesOf(fields, lostDetailsOf(unkept.request), models),
    ];
}

const LOSSES = new Map([
    [REQUEST_ITEM_KIND, requestLossesOf],
    [GRAPHQL_REQUEST_ITEM_KIND, requestLossesOf],
    [GRPC_REQUEST_ITEM_KIND, requestLossesOf],
    [MESSAGE_ITEM_KIND, messageLossesOf],
    [MQTT_MESSAGE_ITEM_KIND, mqttLossesOf],
    [SOCKETIO_MESSAGE_ITEM_KIND, socketIoLossesOf],
    [STOMP_MESSAGE_ITEM_KIND, stompLossesOf],
]);

/** What the format loses of this item, the row's to say; the item still leaves. */
export function itemNoteOf(
    item: CollectionItem,
    unkept: UnkeptLevels,
    models: ModelSchemas = new Map(),
): LevelNote {
    const losses = (LOSSES.get(item.kind)?.(item, unkept, models) ?? []).filter(
        (loss) => loss !== undefined,
    );

    return losses.length === 0 ? {} : { unkept: [...new Set(losses)] };
}

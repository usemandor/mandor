import { createHash } from 'node:crypto';

import type { HistoryEntry, HttpResponse, ResponseBody } from '@mandor/schema';
import {
    type BodyHold,
    diskBodySpill,
    decodedBytes,
    encodingOf,
    type SendEvent,
    type SentRequest,
} from '@mandor/runner';

import { historyGraphqlOf } from './history-graphql-of.js';
import { historyGrpcOf } from './history-grpc-of.js';
import { HISTORY_INLINE_BYTES } from './history-limits.js';
import { namedRequest } from './named-request.js';

/** A send that left the machine: the only kind that has a request to remember. */
export type RecordedSend = SendEvent & { sent: SentRequest };

const UNKNOWN_TYPE = 'application/octet-stream';

function contentTypeOf(headers: readonly (readonly [string, string])[]): string {
    return headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? UNKNOWN_TYPE;
}

/** The store of bodies of the origin, and the hold of the send that writes to it. */
type BodyStore = { root: string; hold: BodyHold | undefined };

/** Writes the bytes to the store of bodies, the same one a response too big for memory uses. */
async function storedBody(
    store: BodyStore,
    bytes: Uint8Array,
    contentType: string,
): Promise<ResponseBody> {
    const ref = createHash('sha256').update(bytes).digest('hex');
    const spill = await diskBodySpill(store.root, store.hold);

    try {
        await spill.write(bytes);
        await spill.finish(ref);
    } catch (error) {
        await spill.abort();

        throw error;
    }

    return { kind: 'stored', ref, bytes: bytes.length, contentType };
}

/**
 * A body that was read while it went out is read once more into the store. A file that changed
 * since leaves the entry without it: what it holds now is not what left.
 */
async function streamedBody(
    store: BodyStore,
    body: Exclude<NonNullable<SentRequest['bytes']>, Uint8Array>,
    contentType: string,
): Promise<ResponseBody | null> {
    const hash = createHash('sha256');
    const spill = await diskBodySpill(store.root, store.hold);

    try {
        for await (const piece of body.chunks()) {
            hash.update(piece);
            await spill.write(piece);
        }

        const ref = hash.digest('hex');

        await spill.finish(ref);

        return { kind: 'stored', ref, bytes: body.byteLength, contentType };
    } catch {
        await spill.abort();

        return null;
    }
}

async function requestBodyOf(store: BodyStore, sent: SentRequest): Promise<ResponseBody | null> {
    const { bytes } = sent;

    if (bytes === undefined || bytes.byteLength === 0) {
        return null;
    }

    if (!(bytes instanceof Uint8Array)) {
        return streamedBody(store, bytes, contentTypeOf(sent.headers));
    }

    if (bytes.length > HISTORY_INLINE_BYTES) {
        return storedBody(store, bytes, contentTypeOf(sent.headers));
    }

    return { kind: 'inline', ...encodingOf(bytes) };
}

/** The body of a response as the entry keeps it: a stored one by its ref, a big one stored now. */
async function responseBodyOf(
    store: BodyStore,
    response: HttpResponse,
): Promise<ResponseBody | null> {
    const { body } = response;

    if (body === null || body.kind === 'stored') {
        return body;
    }

    const bytes = decodedBytes(body);

    return bytes.length > HISTORY_INLINE_BYTES
        ? storedBody(store, bytes, response.bodyType ?? contentTypeOf(response.headers))
        : body;
}

async function keptResponse(store: BodyStore, response: HttpResponse): Promise<HttpResponse> {
    return { ...response, body: await responseBodyOf(store, response) };
}

async function outcomeOf(store: BodyStore, event: RecordedSend): Promise<HistoryEntry['outcome']> {
    const { outcome } = event;

    if (outcome.ok) {
        return { kind: 'response', response: await keptResponse(store, outcome.value) };
    }

    const { code, message } = outcome.error;
    const failed = { kind: 'failure', code, message } as const;

    if (outcome.response === undefined) {
        return failed;
    }

    return { ...failed, response: await keptResponse(store, outcome.response) };
}

/**
 * The entry of a send that ended: the request as it left, resolved, and the response, or the
 * reason it failed with what arrived of one. The template is not kept, because HAR and the comparison need what
 * went out. Where it carried a secret of a variable, it says the name of the variable. Bodies past
 * the inline limit go to the store of bodies and stay here by reference.
 */
export async function historyEntryOf(root: string, event: RecordedSend): Promise<HistoryEntry> {
    const { input } = event;
    const sent = namedRequest(event.sent, event.secrets ?? []);
    const store = { root, hold: event.hold };
    const graphql = historyGraphqlOf(input.request);
    const grpc = historyGrpcOf(input.request);

    return {
        id: input.sendId,
        workspaceId: input.workspaceId,
        itemPath: input.itemPath,
        environmentId: input.environmentId,
        sentAt: event.startedAt.toISOString(),
        request: {
            method: sent.method,
            url: sent.url,
            headers: sent.headers,
            body: await requestBodyOf(store, sent),
            ...(graphql === undefined ? {} : { graphql }),
            ...(grpc === undefined ? {} : { grpc }),
        },
        outcome: await outcomeOf(store, event),
    };
}

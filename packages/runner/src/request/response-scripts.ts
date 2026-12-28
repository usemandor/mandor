import { readFile } from 'node:fs/promises';

import { charsetOf, type HttpResponse, type ResponseBody } from '@mandor/schema';
import { bodyFile } from '@mandor/store-fs';
import type { SendBody } from '@mandor/transport-sync';

import { answerRedactor } from '../secret/redact-message.js';
import { type ChainSnapshot, limitsOf } from '../script/run-chain.js';
import { variableSnapshot } from '../script/variable-snapshot.js';
import { signingScopeOf } from '../script/signing-scope.js';
import type { SendGuard } from './guarded-resolution.js';
import { wholeOf } from './joined-body.js';
import { requestScripts, type SendScripts } from './request-scripts.js';
import { decodedBytes } from './response-of.js';
import { runSendChain, varsOf, type ScriptsOutput, type SendRun } from './send-chain.js';
import type { SentRequest } from './send-event.js';

type Hide = (text: string) => string;

type Line = { name: string; value: string };

/** A body as a script gets it: its text, or the limit it went past. Neither when it is not text. */
export type ReadBody = { text?: string; overBytes?: number };

/**
 * What a script may read of some bytes: nothing when they are too many, or are not text in the
 * charset their type declares, UTF-8 when it declares none.
 */
function readBytes(bytes: Uint8Array, maxBytes: number, declaredType = ''): ReadBody {
    if (bytes.byteLength > maxBytes) {
        return { overBytes: maxBytes };
    }

    try {
        return { text: new TextDecoder(charsetOf(declaredType), { fatal: true }).decode(bytes) };
    } catch {
        return {};
    }
}

/** A streamed body is read only when a script may hold it, and left empty once its file changed. */
async function sentRead(body: SendBody, maxBytes: number): Promise<ReadBody> {
    if (body instanceof Uint8Array || body.byteLength > maxBytes) {
        return body instanceof Uint8Array ? readBytes(body, maxBytes) : { overBytes: maxBytes };
    }

    try {
        return readBytes(await wholeOf(body), maxBytes);
    } catch {
        return {};
    }
}

/** A body that cannot be read is one a script cannot read: the answer that came stays. */
async function storedBody(
    root: string,
    ref: string,
    maxBytes: number,
    declaredType: string,
): Promise<ReadBody> {
    try {
        return readBytes(await readFile(bodyFile(root, ref)), maxBytes, declaredType);
    } catch {
        return {};
    }
}

/**
 * The body of an answer as a script of `onResponse` reads it: none when it is over the size a
 * script may read or is not text. Read while the send still holds a stored body, so no removal
 * takes the file first.
 */
export function responseBody(
    root: string,
    body: ResponseBody | null,
    maxBytes: number,
    declaredType = '',
): Promise<ReadBody> {
    if (body === null) {
        return Promise.resolve({ text: '' });
    }

    if (body.kind === 'stored') {
        return body.bytes > maxBytes
            ? Promise.resolve({ overBytes: maxBytes })
            : storedBody(root, body.ref, maxBytes, declaredType);
    }

    return Promise.resolve(readBytes(decodedBytes(body), maxBytes, declaredType));
}

function linesOf(pairs: readonly (readonly [string, string])[], hide: Hide): Line[] {
    return pairs.map(([name, value]) => ({ name, value: hide(value) }));
}

/** A body over the size is left empty and says so; one that is not text is left empty. */
function sentBody(type: string, { text = '', overBytes }: ReadBody, hide: Hide) {
    return { type, text: hide(text), ...(overBytes === undefined ? {} : { overBytes }) };
}

/** What left, with every secret of this moment hidden: a script reads the request, never a key. */
async function sentPhoto(
    sent: SentRequest,
    bodyType: string,
    { maxBytes, hide }: { maxBytes: number; hide: Hide },
): Promise<NonNullable<ChainSnapshot['request']>> {
    const query = URL.canParse(sent.url) ? [...new URL(sent.url).searchParams] : [];
    const body =
        sent.bytes === undefined
            ? {}
            : { body: sentBody(bodyType, await sentRead(sent.bytes, maxBytes), hide) };

    return {
        url: hide(sent.url),
        method: sent.method,
        headers: linesOf(sent.headers, hide),
        query: linesOf(query, hide),
        ...body,
    };
}

function responsePhoto(
    response: HttpResponse,
    body: ReadBody,
    hide: Hide,
): NonNullable<ChainSnapshot['response']> {
    return {
        status: response.status,
        headers: linesOf(response.headers, hide),
        ...body,
        ...(body.text === undefined ? {} : { text: hide(body.text) }),
        bodyBytes: response.sizes.bodyBytes,
        timeMs: response.timings.totalMs,
    };
}

/** An answer and what left for it: what the scripts of `onResponse` read. */
export type AnsweredSend = {
    guard: SendGuard;
    sent: SentRequest | undefined;
    response: HttpResponse;
    /** The body as a script reads it, taken while the send held it. */
    body: ReadBody;
};

/**
 * The scripts of `onResponse`. Everything they read goes through the secrets known now, not those
 * of when the send began: a secret the send learnt on the way is hidden too. They change nothing
 * of an answer that already came; what they set is for the sends after.
 */
export async function scriptsOnResponse(
    deps: SendScripts,
    run: SendRun,
    answered: AnsweredSend,
): Promise<ScriptsOutput> {
    const hide = answerRedactor();
    const { scope, base, applied } = answered.guard;
    const limit = { maxBytes: limitsOf(deps.scripts).payloadBytes, hide };
    const request =
        answered.sent === undefined
            ? {}
            : { request: await sentPhoto(answered.sent, applied.request.body.type, limit) };
    const response = responsePhoto(answered.response, answered.body, hide);
    const set: Record<string, string> = {};

    function photo(): ChainSnapshot {
        const values = { ...deps.scriptVariables.values(run.place), ...set };

        return { variables: variableSnapshot(scope, values), ...request, response };
    }

    return runSendChain(deps, {
        ...run,
        list: requestScripts(scope.chain, base, 'onResponse'),
        snapshot: photo(),
        advance: (_snapshot, effects) => {
            Object.assign(set, varsOf(effects));

            return photo();
        },
        secretNames: scope.secretNames,
        signing: (set) => signingScopeOf(scope, set),
    });
}

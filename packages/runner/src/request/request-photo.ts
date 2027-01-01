import {
    inheritedHeaders,
    type FolderChainLevel,
    type RequestLine,
    type SendableBody,
    type SendableBodyOf,
} from '@mandor/schema';
import { wireJson } from '@mandor/validate';

import type { ChainSnapshot } from '../script/run-chain.js';
import type { AppliedEffects } from './apply-script-effects.js';

type RequestPhoto = NonNullable<ChainSnapshot['request']>;

type Line = RequestPhoto['headers'][number];

/**
 * The body a script reads as text; another kind shows only its type, and none of what it holds.
 * JSON reads as it goes on the wire, without its comments, so that signing it signs what goes out.
 */
const TEXT_OF_BODY: { [T in SendableBody['type']]: (body: SendableBodyOf<T>) => string } = {
    json: (body) => wireJson(body.content),
    text: (body) => body.content,
    xml: (body) => body.content,
    none: () => '',
    urlencoded: () => '',
    form: () => '',
    binary: () => '',
    graphql: () => '',
    grpc: (body) => wireJson(body.message),
};

function textOf<T extends SendableBody['type']>(type: T, body: SendableBodyOf<T>): string {
    return TEXT_OF_BODY[type](body);
}

function linesOf(lines: readonly RequestLine[]): Line[] {
    return lines
        .filter((line) => line.enabled && line.key !== '')
        .map((line) => ({ name: line.key, value: line.value }));
}

/**
 * The headers that leave once the inherited lines are merged and the ones a script deleted are
 * out. Main sends with it and a script reads it, so both see the same list.
 */
export function sentHeaders(
    chain: readonly FolderChainLevel[],
    applied: Pick<AppliedEffects, 'request' | 'droppedHeaders'>,
): RequestLine[] {
    return inheritedHeaders(chain, applied.request.headers).sent.filter(
        (line) => !applied.droppedHeaders.has(line.key.toLowerCase()),
    );
}

/**
 * The request as a script sees it: the templates as written, `{{var}}` literal, the headers it
 * inherits beside its own, and no auth and no settings. A body that is not text shows its type
 * alone.
 */
export function requestPhoto(
    chain: readonly FolderChainLevel[],
    applied: Pick<AppliedEffects, 'request' | 'droppedHeaders'>,
): RequestPhoto {
    const { request } = applied;

    return {
        url: request.url,
        method: request.method,
        headers: linesOf(sentHeaders(chain, applied)),
        query: linesOf(request.query),
        body: { type: request.body.type, text: textOf(request.body.type, request.body) },
    };
}

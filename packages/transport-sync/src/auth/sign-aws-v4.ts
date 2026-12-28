import { createHash, createHmac } from 'node:crypto';

import type { SyncAwsAuth, SyncRequest } from '../request/sync-request.js';
import type { SendBody } from '../request/streamed-body.js';
import { canonicalPath, canonicalQuery, signsAsS3 } from './aws-canonical.js';
import { awsScopeOf } from './aws-scope.js';

type Header = readonly [string, string];

const ALGORITHM = 'AWS4-HMAC-SHA256';

/**
 * What the signature leaves out: the headers a proxy, the jar or the transport itself may add or
 * change after the signing, as the AWS SDKs leave them out.
 */
const UNSIGNED = new Set([
    'authorization',
    'cookie',
    'connection',
    'expect',
    'http2-settings',
    'keep-alive',
    'proxy-authorization',
    'proxy-connection',
    'te',
    'trailer',
    'transfer-encoding',
    'upgrade',
    'user-agent',
    'x-amzn-trace-id',
]);

function sha256(data: string | Uint8Array): string {
    return createHash('sha256').update(data).digest('hex');
}

function hmac(key: string | Buffer, data: string): Buffer {
    return createHmac('sha256', key).update(data).digest();
}

/** `20150830T123600Z`: the time of the signature as AWS writes it, in UTC to the second. */
function amzDateOf(now: Date): string {
    return now.toISOString().replace(/[-:]|\.\d{3}/g, '');
}

function writtenOf(headers: readonly Header[], name: string): string | undefined {
    return headers.find(([key]) => key.toLowerCase() === name)?.[1];
}

/**
 * The headers the signature covers, by lower-case name: values trimmed, spaces collapsed. A `Host`
 * written by hand is the one that goes on the wire, so it takes the place of the url's.
 */
function canonicalHeaders(host: string, headers: readonly Header[]): Map<string, string> {
    const signed = new Map<string, string>();

    for (const [name, value] of headers) {
        const key = name.toLowerCase();

        if (UNSIGNED.has(key)) {
            continue;
        }

        const clean = value.trim().replace(/\s+/g, ' ');
        const before = signed.get(key);

        signed.set(key, before === undefined ? clean : `${before},${clean}`);
    }

    if (!signed.has('host')) {
        signed.set('host', host);
    }

    return new Map([...signed].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** The key derived from the secret, one HMAC per part of the scope, signs the string to sign. */
function signatureOf(secretAccessKey: string, scope: string, toSign: string): string {
    const key = scope
        .split('/')
        .reduce<string | Buffer>(
            (previous, part) => hmac(previous, part),
            `AWS4${secretAccessKey}`,
        );

    return createHmac('sha256', key).update(toSign).digest('hex');
}

/** The hash of a body held whole; a streamed one is hashed by the caller, which can wait. */
function heldHash(body: SendBody = new Uint8Array()): string {
    if (!(body instanceof Uint8Array)) {
        throw new TypeError('a streamed body is hashed before it is signed');
    }

    return sha256(body);
}

type Signed = { amzDate: string; payloadHash: string; service: string; token: string };

/** The headers the signature adds: each one only when the request does not write it already. */
function addedHeaders(
    written: readonly Header[],
    { amzDate, payloadHash, service, token }: Signed,
): Header[] {
    const added: readonly (readonly [string, string, boolean])[] = [
        ['X-Amz-Date', amzDate, true],
        ['X-Amz-Security-Token', token, token !== ''],
        ['X-Amz-Content-Sha256', payloadHash, signsAsS3(service)],
    ];

    return added
        .filter(
            ([name, , wanted]) => wanted && writtenOf(written, name.toLowerCase()) === undefined,
        )
        .map(([name, value]) => [name, value]);
}

/**
 * The request with the headers of an AWS Signature Version 4 on it: the time, the session
 * token of temporary keys, the payload hash S3 reads, and the `Authorization` that signs them
 * with the rest of the headers, the url and the body. A time, a session token or a payload hash
 * written by hand is signed as it is, `UNSIGNED-PAYLOAD` included, and goes out once.
 */
export function signAwsV4(
    request: SyncRequest,
    auth: Omit<SyncAwsAuth, 'scheme'>,
    now: Date,
    bodyHash?: string,
): SyncRequest {
    const url = new URL(request.url);
    const { region, service } = awsScopeOf(url.hostname, auth.region, auth.service);
    const amzDate = writtenOf(request.headers, 'x-amz-date') ?? amzDateOf(now);
    const day = amzDate.slice(0, 8);
    const writtenHash = writtenOf(request.headers, 'x-amz-content-sha256');
    const payloadHash = writtenHash ?? bodyHash ?? heldHash(request.body);
    const token = auth.sessionToken ?? '';
    const added = addedHeaders(request.headers, { amzDate, payloadHash, service, token });
    const headers = [...request.headers, ...added];
    const canonical = canonicalHeaders(url.host, headers);
    const signedNames = [...canonical.keys()].join(';');
    const canonicalRequest = [
        request.method,
        canonicalPath(url.pathname, service),
        canonicalQuery(url.searchParams),
        [...canonical].map(([name, value]) => `${name}:${value}\n`).join(''),
        signedNames,
        payloadHash,
    ].join('\n');
    const scope = `${day}/${region}/${service}/aws4_request`;
    const toSign = [ALGORITHM, amzDate, scope, sha256(canonicalRequest)].join('\n');
    const signature = signatureOf(auth.secretAccessKey, scope, toSign);
    const authorization = `${ALGORITHM} Credential=${auth.accessKeyId}/${scope}, SignedHeaders=${signedNames}, Signature=${signature}`;

    return { ...request, headers: [...headers, ['Authorization', authorization]] };
}

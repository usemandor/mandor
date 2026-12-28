import { mkdir, mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { httpResponseSchema, type ResponseBody } from '@mandor/schema';
import type { SyncResponse } from '@mandor/transport-sync';
import { bodiesDir, bodyFile } from '@mandor/store-fs';

import { SPILL_BYTES } from '../../src/request/body-limits.js';
import { graphqlVerdictOf } from '../../src/request/graphql-verdict.js';
import { READ_BACK_BYTES } from '../../src/request/stored-text.js';
import { httpResponseOf } from '../../src/request/response-of.js';

const REF = 'a'.repeat(64);
const URL_ASKED = 'https://api.test/v1/users';
const NOW = new Date('2026-09-30T10:00:00.000Z');
const FAILED = JSON.stringify({ data: null, errors: [{ message: 'no such user' }] });

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-graphql-verdict-'));
    await mkdir(bodiesDir(root), { recursive: true });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function inline(text: string): ResponseBody {
    return { kind: 'inline', encoding: 'utf8', text };
}

function stored(bytes: number, ref = REF): ResponseBody {
    return { kind: 'stored', ref, bytes, contentType: 'application/json' };
}

function answered(body: ResponseBody | null, type = 'application/json') {
    return { body, headers: [['content-type', type]] as [string, string][] };
}

/** The bytes of the body that came, as the transport hands them. */
function answer(text: string): SyncResponse {
    const bytes = new TextEncoder().encode(text);

    return {
        status: 200,
        statusText: 'OK',
        httpVersion: '1.1',
        headers: [['content-type', 'application/json']],
        body: { kind: 'inline', bytes },
        sizes: {
            transferredBytes: bytes.length,
            bodyBytes: bytes.length,
            decoded: true,
            headerBytes: 0,
            requestHeaderBytes: 0,
            requestBodyBytes: 0,
        },
        timings: { dnsMs: 1, connectMs: 1, tlsMs: 0, firstByteMs: 1, totalMs: 3, viaProxy: false },
        redirects: [],
    };
}

/**
 * A GraphQL answer of exactly `bytes` bytes, padded inside `data`: the size is what the verdict
 * looks at, and the same text can be read as an inline body or from a file.
 */
function graphqlOf(bytes: number, errors: readonly { message: string }[]): string {
    const errorsPart = errors.length === 0 ? {} : { errors };
    const bare = JSON.stringify({ data: { pad: '' }, ...errorsPart });

    return JSON.stringify({ data: { pad: 'x'.repeat(bytes - bare.length) }, ...errorsPart });
}

const SOME_ERRORS = [{ message: 'no such hero' }, { message: 'not allowed' }];

describe('the errors of an answer that came as text', () => {
    it('are read from a 200 that carries them, and the response still passes its schema', async () => {
        const response = httpResponseOf(answer(FAILED), NOW, URL_ASKED);
        const verdict = await graphqlVerdictOf(root, answered(response.body), 'graphql');

        expect(verdict).toEqual({ graphqlErrors: { count: 1, messages: ['no such user'] } });
        expect(httpResponseSchema.safeParse({ ...response, ...verdict }).success).toBe(true);
    });

    it('are not looked for in a body the request did not send as graphql', async () => {
        expect(await graphqlVerdictOf(root, answered(inline(FAILED)), 'json')).toStrictEqual({});
    });

    it('are absent from an answer that went well, and from one with no body', async () => {
        expect(
            await graphqlVerdictOf(root, answered(inline('{"data":{"a":1}}')), 'graphql'),
        ).toStrictEqual({});
        expect(await graphqlVerdictOf(root, answered(null), 'graphql')).toStrictEqual({});
    });

    it('are not read from a body that is not text', async () => {
        const binary: ResponseBody = { kind: 'inline', encoding: 'base64', data: '//4A' };

        expect(await graphqlVerdictOf(root, answered(binary), 'graphql')).toStrictEqual({});
    });
});

describe('the errors of an answer that stayed on disk', () => {
    /** C4: the same answer was failed at 1 048 575 bytes and passed at 1 048 577. */
    it('are the same ones the same answer carries inline, past the size that spills', async () => {
        const text = graphqlOf(SPILL_BYTES + 1, SOME_ERRORS);

        await writeFile(bodyFile(root, REF), text);

        const onDisk = await graphqlVerdictOf(root, answered(stored(SPILL_BYTES + 1)), 'graphql');

        expect(onDisk).toEqual({
            graphqlErrors: { count: 2, messages: ['no such hero', 'not allowed'] },
        });
        expect(onDisk).toEqual(await graphqlVerdictOf(root, answered(inline(text)), 'graphql'));
    });

    it('are absent from a stored answer that went well', async () => {
        await writeFile(bodyFile(root, REF), graphqlOf(SPILL_BYTES + 1, []));

        expect(
            await graphqlVerdictOf(root, answered(stored(SPILL_BYTES + 1)), 'graphql'),
        ).toStrictEqual({});
    });

    it('are not looked for in a stored body the request did not send as graphql', async () => {
        await writeFile(bodyFile(root, REF), graphqlOf(SPILL_BYTES + 1, SOME_ERRORS));

        expect(
            await graphqlVerdictOf(root, answered(stored(SPILL_BYTES + 1)), 'json'),
        ).toStrictEqual({});
    });

    /** What is not text carries no JSON `errors`, as an inline body that is not text carries none. */
    it('are not read from a stored body that is not text', async () => {
        await writeFile(bodyFile(root, REF), Buffer.from([0xff, 0xfe, 0x00, 0x80]));

        expect(await graphqlVerdictOf(root, answered(stored(4)), 'graphql')).toStrictEqual({});
    });

    /** The most that is read is the whole of it: whitespace after the JSON is still JSON. */
    it('are read from a body of exactly the most that is read', async () => {
        const file = Buffer.alloc(READ_BACK_BYTES, ' ');

        file.write('{"errors":[{"message":"at the edge"}]}');
        await writeFile(bodyFile(root, REF), file);

        expect(await graphqlVerdictOf(root, answered(stored(READ_BACK_BYTES)), 'graphql')).toEqual({
            graphqlErrors: { count: 1, messages: ['at the edge'] },
        });
    });
});

describe('an answer that was not checked', () => {
    /** A sparse file: no 16 MiB of JSON is made to say that the file is too big. */
    it('is marked, not passed as clean, when it is over the most that is read', async () => {
        await writeFile(bodyFile(root, REF), '');
        await truncate(bodyFile(root, REF), READ_BACK_BYTES + 1);

        expect(
            await graphqlVerdictOf(root, answered(stored(READ_BACK_BYTES + 1)), 'graphql'),
        ).toEqual({
            graphqlUninspected: true,
        });
    });

    it('is marked when its file cannot be read: the answer came all the same', async () => {
        expect(await graphqlVerdictOf(root, answered(stored(9)), 'graphql')).toEqual({
            graphqlUninspected: true,
        });
        expect(await graphqlVerdictOf(root, answered(stored(9, '../x')), 'graphql')).toEqual({
            graphqlUninspected: true,
        });
    });

    it('is not marked when the request did not send graphql: nobody was to read it', async () => {
        expect(await graphqlVerdictOf(root, answered(stored(READ_BACK_BYTES + 1)), 'json')).toEqual(
            {},
        );
    });
});

describe('a GraphQL answer that starts with a byte order mark', () => {
    it('tells its errors as any other', async () => {
        const { body } = httpResponseOf(answer(`\uFEFF${FAILED}`), NOW, URL_ASKED);

        await expect(graphqlVerdictOf(root, answered(body), 'graphql')).resolves.toMatchObject({
            graphqlErrors: { count: 1, messages: ['no such user'] },
        });
    });
});

describe('the errors of an answer in another charset than utf-8', () => {
    const type = 'application/json; charset=utf-16le';
    const bytes = Buffer.from(FAILED, 'utf16le');
    const told = { graphqlErrors: { count: 1, messages: ['no such user'] } };

    it('are read in the charset its type declares, in memory', async () => {
        const body = inline(bytes.toString('utf8'));

        expect(await graphqlVerdictOf(root, answered(body, type), 'graphql')).toEqual(told);
    });

    it('are read in it from the file of a stored body too', async () => {
        await writeFile(bodyFile(root, REF), bytes);

        const body = { ...stored(bytes.length), contentType: type };

        expect(await graphqlVerdictOf(root, answered(body, type), 'graphql')).toEqual(told);
    });
});

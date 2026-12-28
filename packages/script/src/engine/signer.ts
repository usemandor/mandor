import { createHash, createHmac, randomBytes, randomUUID, type Hash, type Hmac } from 'node:crypto';

import { z } from 'zod';

import {
    fillSecrets,
    fillText,
    unfilledName,
    withSet,
    type Filled,
    type SigningText,
} from './signed-text.js';

const ALGORITHMS = ['md5', 'sha1', 'sha256', 'sha384', 'sha512'] as const;

type Algorithm = (typeof ALGORITHMS)[number];

const CITED_UNITS = 40;

/**
 * How data and keys cross from the guest: a text (`t…`), or bytes as hex, `d…` when they are a
 * digest it knows to be made of a secret, `b…` any other.
 */
const part = z.string().regex(/^(t[\s\S]*|[bd](?:[0-9a-f]{2})*)$/);

/**
 * How many signatures made of a secret one run may read. Each one read is remembered in every
 * spelling, to hide it: past this one would show, so none is given.
 */
const MAX_SHOWN = 4096;

/** What the script set before it signs, which goes over every level. */
const set = z.record(z.string(), z.string()).optional();

/** One thing the guest asks of the signer. `plain` is `crypto.subtle`, which fills no secret. */
const requestSchema = z.discriminatedUnion('op', [
    z.object({ op: z.literal('hash'), plain: z.boolean(), algorithm: z.string(), data: part, set }),
    z.object({
        op: z.literal('hmac'),
        plain: z.boolean(),
        algorithm: z.string(),
        key: part,
        data: part,
        set,
    }),
    z.object({ op: z.literal('shown'), data: part }),
    z.object({ op: z.literal('random'), count: z.number().int().min(0).max(65_536) }),
    z.object({ op: z.literal('uuid') }),
]);

type Request = z.infer<typeof requestSchema>;

type Digesting = Extract<Request, { op: 'hash' | 'hmac' }>;

export type Signer = {
    /** Answers one request of the guest, both as JSON; a request that cannot be met throws. */
    ask(request: string): string;
    /** What this run made out of a secret: main hides it wherever it is shown. */
    derived(): string[];
};

/** `digests` as bytes and `spellings` as texts: of those a script read, and of no other. */
type State = { signing: SigningText; spellings: Set<string>; digests: Set<string> };

function algorithmOf(name: string): Algorithm {
    const wanted = name.toLowerCase().replace('sha-', 'sha');
    const found = ALGORITHMS.find((algorithm) => algorithm === wanted);

    if (found === undefined) {
        const cited = name.slice(0, CITED_UNITS);

        throw new Error(
            `mandor.crypto has no algorithm "${cited}": it has ${ALGORITHMS.join(', ')}`,
        );
    }

    return found;
}

function bytesOfHex(hex: string): string {
    return Buffer.from(hex, 'hex').toString('latin1');
}

/** A part ready to sign: a text as a send fills it, bytes with their secrets alone. */
function partOf(signing: SigningText, value: string, plain: boolean): Filled {
    const rest = value.slice(1);
    const filled = value.startsWith('t')
        ? fillText(rest, signing)
        : fillSecrets(bytesOfHex(rest), signing);

    if (plain && filled.secret) {
        throw new Error('crypto.subtle fills in no secret: sign with mandor.crypto');
    }

    return filled;
}

/** A key has no `{{name}}` left, but one it writes escaped. */
function keyOf(signing: SigningText, value: string, plain: boolean): Filled {
    const filled = partOf(signing, value, plain);
    const left = plain || value.includes('\\{{') ? undefined : unfilledName(filled.bytes);

    if (left !== undefined) {
        throw new Error(`mandor.crypto: "{{${left}}}" in the key is no variable with a value`);
    }

    return filled;
}

function holdsAny(bytes: string, made: ReadonlySet<string>): boolean {
    for (const each of made) {
        if (bytes.includes(each)) {
            return true;
        }
    }

    return false;
}

/** Whether the data holds something already made out of a secret, as bytes or as written. */
function carries(state: State, bytes: string): boolean {
    return holdsAny(bytes, state.digests) || holdsAny(bytes, state.spellings);
}

function remember(state: State, digest: Buffer): void {
    const hex = digest.toString('hex');
    const bytes = digest.toString('latin1');

    if (!state.digests.has(bytes) && state.digests.size >= MAX_SHOWN) {
        throw new Error(
            `mandor.crypto: a run can hide no more than ${String(MAX_SHOWN)} signatures made with a secret. To chain them, pass each digest on as it is, without reading its text`,
        );
    }

    state.digests.add(bytes);

    for (const spelling of [hex, hex.toUpperCase()]) {
        state.spellings.add(spelling);
    }

    state.spellings.add(digest.toString('base64'));
    state.spellings.add(digest.toString('base64url'));
}

function hasherOf(algorithm: Algorithm, key: Filled | undefined): Hash | Hmac {
    if (key === undefined) {
        return createHash(algorithm);
    }

    return createHmac(algorithm, Buffer.from(key.bytes, 'latin1'));
}

/**
 * A digest of data that holds a secret gives the secret away to whoever can guess it, so it is
 * one too. A signature whose secret is only the key is not: it is what goes out.
 */
function sign(state: State, request: Digesting): string {
    const signing = withSet(state.signing, request.set ?? {});
    const data = partOf(signing, request.data, request.plain);
    const hidden = request.data.startsWith('d') || data.secret || carries(state, data.bytes);
    const algorithm = algorithmOf(request.algorithm);
    const key = 'key' in request ? keyOf(signing, request.key, request.plain) : undefined;
    const digest = hasherOf(algorithm, key).update(data.bytes, 'latin1').digest();

    // `crypto.subtle` hands the bytes over at once; a digest of `mandor.crypto` tells when read.
    if (hidden && request.plain) {
        remember(state, digest);
    }

    return JSON.stringify({
        hex: digest.toString('hex'),
        base64: digest.toString('base64'),
        base64url: digest.toString('base64url'),
        secret: hidden,
        dynamic: [...(key?.dynamic ?? []), ...data.dynamic],
    });
}

const ANSWERS: {
    [K in Request['op']]: (state: State, request: Extract<Request, { op: K }>) => string;
} = {
    hash: sign,
    hmac: sign,
    shown: (state, { data }) => {
        remember(state, Buffer.from(data.slice(1), 'hex'));

        return '{}';
    },
    random: (_state, { count }) => JSON.stringify({ hex: randomBytes(count).toString('hex') }),
    uuid: () => JSON.stringify({ uuid: randomUUID() }),
};

/** The signer of one run, with what main gave it to fill. */
export function newSigner(signing: SigningText): Signer {
    const state: State = { signing, spellings: new Set(), digests: new Set() };

    return {
        ask(text) {
            const request = requestSchema.parse(JSON.parse(text));

            return (ANSWERS[request.op] as (state: State, request: Request) => string)(
                state,
                request,
            );
        },
        derived: () => [...state.spellings],
    };
}

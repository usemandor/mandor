import type { AnyNode, CallExpression } from 'acorn';
import { full } from 'acorn-walk';

import { callOf, wordOf } from '../chain-words.js';

import { plainArguments, type CryptoScript } from './crypto-script.js';
import { textOf } from './draft.js';
import { HASH_CALLS } from './library-calls.js';
import { secretsIn, type SecretRead } from './secret-reads.js';
import { around, isClear, rangeOf, wrap, writeSecrets, type Writing } from './writing.js';

/** One `.word(…)` of a chain, and where its call sits. */
type Step = { word: string; call: CallExpression; at: number };

type Chain = { create: Step; update: Step; digest: Step };

/** What the chain signs: the algorithm, the data and, of an HMAC, its key. */
type Signing = { algorithm: string; data: AnyNode; key: AnyNode | undefined; encoding: string };

const ALGORITHMS: ReadonlySet<string> = new Set(HASH_CALLS.values());
const ENCODINGS: ReadonlySet<unknown> = new Set(['hex', 'base64', 'base64url']);
const TEXT_INPUTS: ReadonlySet<unknown> = new Set(['utf8', 'utf-8']);

const KEYED: ReadonlyMap<string, boolean> = new Map([
    ['createHash', false],
    ['createHmac', true],
]);

function stepAfter(ancestors: readonly AnyNode[], at: number): Step | undefined {
    const inner = ancestors[at];
    const holder = ancestors[at - 1];

    if (inner === undefined || holder?.type !== 'MemberExpression' || holder.object !== inner) {
        return undefined;
    }

    const call = callOf(holder, ancestors[at - 2]);

    return call === undefined ? undefined : { at: at - 2, call, word: wordOf(holder) };
}

function chainOf(ancestors: readonly AnyNode[]): Chain | undefined {
    const create = stepAfter(ancestors, ancestors.length - 1);
    const update = create === undefined ? undefined : stepAfter(ancestors, create.at);
    const digest = update === undefined ? undefined : stepAfter(ancestors, update.at);

    if (create === undefined || update?.word !== 'update' || digest?.word !== 'digest') {
        return undefined;
    }

    return { create, digest, update };
}

function literal(node: AnyNode | undefined): unknown {
    if (node?.type !== 'Literal') {
        return undefined;
    }

    return node.value;
}

/** The data of `update`, which is a text: its second argument only says so. */
function updated({ call }: Step): AnyNode | undefined {
    const [data, encoding] = plainArguments(call, call.arguments.length) ?? [];
    const known = encoding === undefined || TEXT_INPUTS.has(literal(encoding));

    return known && call.arguments.length <= 2 ? data : undefined;
}

function signingOf({ create, digest, update }: Chain): Signing | undefined {
    const keyed = KEYED.get(create.word);
    const [name, key] = plainArguments(create.call, keyed === true ? 2 : 1) ?? [];
    const algorithm = String(literal(name)).toLowerCase();
    const encoding = literal(plainArguments(digest.call, 1)?.[0]);
    const data = updated(update);

    if (keyed === undefined || !ALGORITHMS.has(algorithm) || data === undefined) {
        return undefined;
    }

    return typeof encoding === 'string' && ENCODINGS.has(encoding)
        ? { algorithm, data, encoding, key }
        : undefined;
}

/** Whether a `Buffer` is part of it: there is none where the script runs. */
function takesBuffer(node: AnyNode | undefined): boolean {
    let found = false;

    if (node !== undefined) {
        full(node, (inner) => {
            found ||= inner.type === 'Identifier' && inner.name === 'Buffer';
        });
    }

    return found;
}

function secretsOf(script: CryptoScript, { data, key }: Signing): SecretRead[] | undefined {
    const inData = secretsIn(script, data);
    const inKey = key === undefined ? [] : secretsIn(script, key);

    if (takesBuffer(data) || takesBuffer(key)) {
        return undefined;
    }

    return inData === undefined || inKey === undefined ? undefined : [...inData, ...inKey];
}

function openingOf(writing: Writing, { algorithm, key }: Signing): string {
    if (key === undefined) {
        return `mandor.crypto.hash('${algorithm}', `;
    }

    return `mandor.crypto.hmac('${algorithm}', ${textOf(writing.draft, rangeOf(key))}, `;
}

/** `createHash(…).update(…).digest(…)` and its HMAC, as `crypto` of Node writes a signature. */
export function writeNodeSigning(writing: Writing, ancestors: readonly AnyNode[]): boolean {
    const chain = chainOf(ancestors);
    const signing = chain === undefined ? undefined : signingOf(chain);

    if (chain === undefined || signing === undefined) {
        return false;
    }

    const [before, after] = around(chain.digest.call, signing.data);
    const secrets = secretsOf(writing.script, signing);

    if (secrets === undefined || !isClear(writing, before, after)) {
        return false;
    }

    const carried = signing.key === undefined ? undefined : rangeOf(signing.key);

    writeSecrets(writing, secrets);
    wrap(writing, [before, after], [openingOf(writing, signing), `).${signing.encoding}`], carried);

    return true;
}

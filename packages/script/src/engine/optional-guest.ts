import type { QuickJSContext } from 'quickjs-emscripten-core';

import type { StandardName } from '../api/api-entry.js';
import type { ScriptRunInput } from '../contract/script-run.js';

import { addCrypto, HOST_CRYPTO } from './crypto-bridge.js';
import { BYTES_GUEST } from './guest/bytes-guest.js';
import { CLONE_GUEST } from './guest/clone-guest.js';
import { CRYPTO_GUEST } from './guest/crypto-guest.js';
import { MICROTASK_GUEST } from './guest/microtask-guest.js';
import { TEXT_CODEC_GUEST } from './guest/text-codec-guest.js';
import { TIMERS_GUEST } from './guest/timers-guest.js';
import { URL_GUEST } from './guest/url-guest.js';
import { WEB_GUEST } from './guest/web-guest.js';
import { WEBCRYPTO_GUEST } from './guest/webcrypto-guest.js';
import { signingText } from './signed-text.js';
import { newSigner, type Signer } from './signer.js';
import { HOST_TIMERS } from './timer-queue.js';
import { newWebHost } from './web-host.js';

const HOST_WEB = 'mandorWebHost';

/** A part of the guest only a script that names it is given: its weight is its own. */
type Part = {
    named: RegExp;
    guests: readonly string[];
    /** The names of JavaScript it brings, each with what the guest hands over for it. */
    names: Partial<Record<StandardName, string>>;
};

const PARTS: readonly Part[] = [
    {
        named: /\bcrypto\b/u,
        guests: [BYTES_GUEST, CRYPTO_GUEST, WEBCRYPTO_GUEST],
        names: { crypto: 'webCrypto' },
    },
    {
        named: /\bText(?:En|De)coder\b/u,
        guests: [BYTES_GUEST, WEB_GUEST, TEXT_CODEC_GUEST],
        names: { TextEncoder: 'TextEncoder', TextDecoder: 'TextDecoder' },
    },
    { named: /\bURL\b/u, guests: [WEB_GUEST, URL_GUEST], names: { URL: 'URL' } },
    {
        named: /\b(?:set|clear)(?:Timeout|Interval)\b/u,
        guests: [TIMERS_GUEST],
        names: {
            setTimeout: 'setTimeout',
            clearTimeout: 'clearTimeout',
            setInterval: 'setInterval',
            clearInterval: 'clearInterval',
        },
    },
    {
        named: /\bqueueMicrotask\b/u,
        guests: [MICROTASK_GUEST],
        names: { queueMicrotask: 'queueMicrotask' },
    },
    {
        named: /\bstructuredClone\b/u,
        guests: [CLONE_GUEST],
        names: { structuredClone: 'structuredClone' },
    },
];

/** The order the pieces go in: each after what it needs. */
const ORDER = [
    BYTES_GUEST,
    WEB_GUEST,
    CRYPTO_GUEST,
    WEBCRYPTO_GUEST,
    TEXT_CODEC_GUEST,
    URL_GUEST,
    TIMERS_GUEST,
    MICROTASK_GUEST,
    CLONE_GUEST,
];

export type OptionalGuest = {
    /** The lines that name the hosts, then the pieces, in order. */
    guests: readonly string[];
    names: Partial<Record<StandardName, string>>;
    /** Whether `mandor.crypto` is there. */
    signs: boolean;
};

/** What of the optional guest the source of a script asks for. */
export function optionalGuestOf(source: string): OptionalGuest {
    const parts = PARTS.filter((part) => part.named.test(source));
    const wanted = new Set(parts.flatMap((part) => part.guests));
    const names = [
        `const CRYPTO_NAME = ${JSON.stringify(HOST_CRYPTO)};`,
        `const WEB_NAME = ${JSON.stringify(HOST_WEB)};`,
        `const TIMERS_NAME = ${JSON.stringify(HOST_TIMERS)};`,
    ];

    return {
        guests: [...names, ...ORDER.filter((guest) => wanted.has(guest))],
        names: Object.assign({}, ...parts.map((part) => part.names)) as OptionalGuest['names'],
        signs: wanted.has(CRYPTO_GUEST),
    };
}

function addWeb(context: QuickJSContext): void {
    const host = newWebHost();
    const ask = context.newFunction(HOST_WEB, (request) =>
        context.newString(host.ask(context.getString(request))),
    );

    context.setProp(context.global, HOST_WEB, ask);
    ask.dispose();
}

/** The hosts the pieces of a source talk to. */
export function optionalHostsOf(
    source: string,
    signer: Signer,
): ((context: QuickJSContext) => void)[] {
    const { guests } = optionalGuestOf(source);
    const hosts: ((context: QuickJSContext) => void)[] = [];

    if (guests.includes(CRYPTO_GUEST)) {
        hosts.push((context) => {
            addCrypto(context, signer);
        });
    }

    if (guests.includes(WEB_GUEST)) {
        hosts.push(addWeb);
    }

    return hosts;
}

/** The signer of a run, with what main gave and the names the snapshot withholds. */
function signerOf({ signing, snapshot }: ScriptRunInput): Signer {
    const withheld = snapshot.variables.filter((one) => 'withheld' in one).map((one) => one.name);

    return newSigner(signingText(signing, withheld));
}

/** What a run of a script with optional pieces talks to, and what it made out of a secret. */
export function optionalRunOf(input: ScriptRunInput): {
    hosts: ((context: QuickJSContext) => void)[];
    derived: () => string[];
} {
    const signer = signerOf(input);

    return { hosts: optionalHostsOf(input.source, signer), derived: () => signer.derived() };
}

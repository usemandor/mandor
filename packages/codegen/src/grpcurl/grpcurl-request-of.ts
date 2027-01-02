import type { CommandParse, CurlNotice } from '@mandor/schema';

import { asBashWouldRead } from '../curl/curl-request-of.js';
import { CurlParseError } from '../curl/curl-parse-error.js';
import { curlTokens } from '../curl/curl-tokens.js';
import { GRPCURL_FLAGS, type GrpcurlDraft } from './grpcurl-options.js';

/** `-name`, `--name` and either with `=value`. */
const FLAG = /^--?([^=]+)(?:=([\s\S]*))?$/u;

/** The subcommands that ask a server what it has: they call no method. */
const ASKING = new Set(['list', 'describe']);

/** Reads one word, and takes from `left` the value of a flag that asks for the next one. */
function readWord(word: string, left: string[], draft: GrpcurlDraft): void {
    const found = FLAG.exec(word);

    if (found === null) {
        draft.words.push(word);

        return;
    }

    const [, name = '', glued] = found;
    const flag = GRPCURL_FLAGS.get(name);

    if (flag === undefined) {
        draft.notices.push({ code: 'unknownOption', subject: word });

        return;
    }

    const value = glued ?? (flag.takesValue ? left.shift() : '');

    if (value === undefined) {
        throw new CurlParseError('missingArgument', `-${name}`);
    }

    flag.read(draft, value, `-${name}`);
}

function draftOf(words: readonly string[], notices: CurlNotice[]): GrpcurlDraft {
    const draft: GrpcurlDraft = {
        headers: [],
        call: {},
        message: '',
        plaintext: false,
        insecure: false,
        words: [],
        notices: [...notices],
    };
    const left = [...words];

    for (let word = left.shift(); word !== undefined; word = left.shift()) {
        readWord(word, left, draft);
    }

    return draft;
}

/** `package.Service.Method` is the same method as `package.Service/Method`. */
function methodOf(word: string): string {
    return word.includes('/') ? word : word.replace(/\.(?=[^.]*$)/u, '/');
}

function parsedOf(draft: GrpcurlDraft): CommandParse {
    const [address, method = '', ...extra] = draft.words;

    if (draft.words.some((word) => ASKING.has(word))) {
        throw new CurlParseError('notACall');
    }

    if (address === undefined) {
        throw new CurlParseError('noUrl');
    }

    const url = draft.plaintext ? address : `grpcs://${address}`;

    return {
        kind: 'grpc',
        request: {
            url,
            headers: draft.headers,
            settings: draft.insecure && !draft.plaintext ? { validateTls: false } : {},
            grpc: { ...draft.call, method: methodOf(method), message: draft.message },
        },
        notices: [
            ...draft.notices,
            ...extra.map((subject) => ({ code: 'extraUrl' as const, subject })),
        ],
    };
}

/** The gRPC call a pasted grpcurl command says. Throws what says why it cannot be read. */
export function grpcurlRequestOf(text: string): CommandParse {
    const tokens = curlTokens(asBashWouldRead(text));
    // The first word is the program: this reads only what was found to run it.
    const [, ...words] = tokens.words;

    return parsedOf(draftOf(words, tokens.notices));
}

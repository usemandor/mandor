import type { CurlNotice, CurlParse, RequestBody, RequestLine } from '@mandor/schema';

import { expandAnsiCQuotes } from './ansi-c-quotes.js';
import { fromCmdText } from './cmd-text.js';
import { authOf } from './curl-auth.js';
import { curlArgs, type CurlArg } from './curl-args.js';
import { curlBody } from './curl-body.js';
import type { CurlFile } from './curl-body-part.js';
import { bodyPartsOf } from './curl-body-parts.js';
import { headerRowsOf, removedHeaders } from './curl-header-rows.js';
import { keptHeaderNotices, withoutRemoved } from './curl-kept-headers.js';
import { methodOf } from './curl-method.js';
import { CurlParseError } from './curl-parse-error.js';
import { settingsOf } from './curl-settings.js';
import { curlTokens } from './curl-tokens.js';
import { curlUrl, isAddress, urlQueryRows } from './curl-url.js';
import { joinContinuations } from './line-continuations.js';
import { pastedCommand } from './pasted-command.js';
import { withPlainPunctuation } from './plain-punctuation.js';

const MULTIPART = /multipart\/form-data/i;

function isCurlCommand(word: string): boolean {
    const name = word.split(/[\\/]/).pop()?.toLowerCase();

    return name === 'curl' || name === 'curl.exe';
}

// A form goes as multipart with a boundary the sender draws: a multipart type the person wrote
// names another boundary, and is left out. Any other body keeps the headers as they are.
function sentHeaders(headers: RequestLine[], body: RequestBody): RequestLine[] {
    if (body.type !== 'form') {
        return headers;
    }

    return headers.filter(
        (header) => !(header.key.toLowerCase() === 'content-type' && MULTIPART.test(header.value)),
    );
}

/** What a command says: the request, the files it names and the options only a send misses. */
export type CurlReading = { parsed: CurlParse; files: CurlFile[]; unheeded: CurlArg[] };

/** The options of a command, its address, what reading it already said and the files read. */
type Args = {
    options: readonly CurlArg[];
    first: string;
    notices: CurlNotice[];
    contents: ReadonlyMap<string, string>;
};

function parsedOf({
    options,
    first,
    notices,
    contents,
}: Args): Pick<CurlReading, 'parsed' | 'files'> {
    const url = curlUrl(first);
    const written = headerRowsOf(options);
    const { parts, get } = bodyPartsOf(options);
    const body = curlBody({ parts, get, headers: written.rows, contents });
    const method = methodOf(options, parts.length > 0);
    const auth = authOf(options, url.user);
    const settings = settingsOf(options);
    const removed = removedHeaders(options);
    const implied = [...written.rows, ...withoutRemoved(body.headers, removed, body.body)];
    const parsed: CurlParse = {
        kind: 'parsed',
        request: {
            method: method.method,
            url: url.url,
            query: [...url.query, ...urlQueryRows(options), ...body.query],
            headers: sentHeaders(implied, body.body),
            body: body.body,
            settings: settings.settings,
            ...(auth ? { auth } : {}),
        },
        notices: [
            ...notices,
            ...written.notices,
            ...keptHeaderNotices(removed, written.rows, body.body),
            ...body.notices,
            ...method.notices,
            ...settings.notices,
        ],
    };

    return { parsed, files: body.files };
}

/** What was copied, as bash would read it: what a page or another shell left there is gone. */
export function asBashWouldRead(text: string): string {
    const command = withPlainPunctuation(fromCmdText(pastedCommand(text)));

    return joinContinuations(expandAnsiCQuotes(command));
}

/** The words of a command and what splitting it said: a text is split, a list already is. */
function wordsOf(command: string | readonly string[]): { words: string[]; notices: CurlNotice[] } {
    if (typeof command !== 'string') {
        const [first = ''] = command;

        return { words: command.slice(isCurlCommand(first) ? 1 : 0), notices: [] };
    }

    const tokens = curlTokens(asBashWouldRead(command));
    const [name = '', ...words] = tokens.words;

    if (!isCurlCommand(name)) {
        throw new CurlParseError('notCurl');
    }

    return { words, notices: tokens.notices };
}

function readCurl(
    command: string | readonly string[],
    contents: ReadonlyMap<string, string>,
): CurlReading {
    const { words, notices } = wordsOf(command);
    const args = curlArgs(words);
    const first = args.urls.find(isAddress) ?? args.urls[0];

    if (first === undefined) {
        throw new CurlParseError('noUrl');
    }

    const extraUrls: CurlNotice[] = args.urls
        .filter((word) => word !== first)
        .map((subject) => ({ code: 'extraUrl', subject }));

    const parsed = parsedOf({
        options: args.options,
        first,
        notices: [...notices, ...args.notices, ...extraUrls],
        contents,
    });

    return { ...parsed, unheeded: args.unheeded };
}

/** What a command that cannot be read says; anything else thrown is a bug, and goes on. */
export function invalidOf(error: unknown): Extract<CurlParse, { kind: 'invalid' }> {
    if (!(error instanceof CurlParseError)) {
        throw error;
    }

    const { reason, subject } = error;

    return subject === undefined
        ? { kind: 'invalid', reason }
        : { kind: 'invalid', reason, subject };
}

/**
 * The request a curl command describes and the files it names. A text is split as bash would,
 * `curl` first; a list is the words a shell already split, taken as they are, `curl` or not.
 * The files in `contents`, by path, are read into the request. Never throws.
 */
export function curlReadingOf(
    command: string | readonly string[],
    contents: ReadonlyMap<string, string> = new Map(),
): CurlReading {
    try {
        return readCurl(command, contents);
    } catch (error) {
        return { parsed: invalidOf(error), files: [], unheeded: [] };
    }
}

/**
 * The request a pasted curl command describes, and what it said that the request could not keep.
 * Never throws: a command that cannot be read is a result that says why.
 */
export function curlRequestOf(text: string): CurlParse {
    return curlReadingOf(text).parsed;
}

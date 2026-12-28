import { HEADER_QUOTE_OF_SHELL, QUOTE_OF_SHELL, type CurlShell } from './curl-quote.js';
import type {
    SnippetBody,
    SnippetBodyOf,
    SnippetFormField,
    SnippetHeader,
    SnippetRequest,
    SnippetSettings,
} from './snippet-request.js';
import { isContentType } from './content-type-header.js';
import { partTypeOf } from './part-type-of.js';

type Quote = (text: string) => string;

/** What ends a line the command goes on after. */
const CONTINUATION: Readonly<Record<CurlShell, string>> = { bash: ' \\', cmd: ' ^' };

/** What makes curl cut a path given to `-F`, or take it as quoted. */
const CUTS_PATH = /[;,"]/;

/** Between double quotes curl takes a text whole, a `\\` or a `"` behind a backslash. */
function quoted(text: string): string {
    return `"${text.replace(/[\\"]/g, '\\$&')}"`;
}

function formPath(path: string): string {
    return CUTS_PATH.test(path) ? quoted(path) : path;
}

/**
 * Curl encodes only what follows the `=`, so the name goes encoded. With no name it would drop
 * the `=`, so that pair is written whole.
 */
function urlencodedLine([name, value]: [string, string], quote: Quote): string {
    if (name === '') {
        return `--data-raw ${quote(`=${encodeURIComponent(value)}`)}`;
    }

    return `--data-urlencode ${quote(`${encodeURIComponent(name)}=${value}`)}`;
}

/** `--form-string` takes no `type=`: a text that names one goes by `-F`, between quotes. */
function textLine(field: SnippetFormField, quote: Quote): string {
    const { name, value } = field;
    const type = partTypeOf(field);

    return type === undefined
        ? `--form-string ${quote(`${name}=${value}`)}`
        : `-F ${quote(`${name}=${quoted(value)};type=${type}`)}`;
}

function fileLine(field: SnippetFormField, quote: Quote): string {
    const type = partTypeOf(field);
    const modifier = type === undefined ? '' : `;type=${type}`;

    return `-F ${quote(`${field.name}=@${formPath(field.value)}${modifier}`)}`;
}

/** A text is sent as is; a file is read by curl from the path the field names. */
const FORM_LINE: Readonly<
    Record<SnippetFormField['kind'], (field: SnippetFormField, quote: Quote) => string>
> = {
    text: textLine,
    file: fileLine,
};

/** Curl calls any data a form; a text says what it is unless the request already did. */
function textHeaders(body: SnippetBodyOf<'text'>, headers: SnippetHeader[]): SnippetHeader[] {
    return headers.some(isContentType) ? headers : [...headers, ['Content-Type', body.contentType]];
}

/** The headers each body goes out with. A multipart one is written by curl, with its boundary. */
const HEADERS_OF_BODY: {
    [T in SnippetBody['type']]: (
        body: SnippetBodyOf<T>,
        headers: SnippetHeader[],
    ) => SnippetHeader[];
} = {
    none: (_body, headers) => headers,
    text: textHeaders,
    urlencoded: (_body, headers) => headers,
    form: (_body, headers) => headers.filter((header) => !isContentType(header)),
};

/** The lines that carry the body, each field on a line of its own. */
const BODY_LINES: {
    [T in SnippetBody['type']]: (body: SnippetBodyOf<T>, quote: Quote) => string[];
} = {
    none: () => [],
    text: (body, quote) => [`--data-raw ${quote(body.text)}`],
    urlencoded: (body, quote) => body.fields.map((field) => urlencodedLine(field, quote)),
    form: (body, quote) => body.fields.map((field) => FORM_LINE[field.kind](field, quote)),
};

function headersOf<T extends SnippetBody['type']>(
    type: T,
    body: SnippetBodyOf<T>,
    headers: SnippetHeader[],
) {
    return HEADERS_OF_BODY[type](body, headers);
}

function bodyLinesOf<T extends SnippetBody['type']>(type: T, body: SnippetBodyOf<T>, quote: Quote) {
    return BODY_LINES[type](body, quote);
}

/** An empty value is sent with `;`: with `:` curl would leave the header out. */
function headerLine([name, value]: SnippetHeader, quote: Quote): string {
    return `-H ${quote(value === '' ? `${name};` : `${name}: ${value}`)}`;
}

/** Curl sends GET with nothing to send and POST with something; any other method is said. */
const IMPLIED_METHOD: Readonly<Record<SnippetBody['type'], string>> = {
    none: 'GET',
    text: 'POST',
    urlencoded: 'POST',
    form: 'POST',
};

/** A HEAD said with `-X` waits for a body that never comes: `--head` does not, and takes none. */
function methodLines({ body, method }: SnippetRequest, quote: Quote, sends: boolean): string[] {
    const upper = method.toUpperCase();

    if (upper === 'HEAD' && !sends) {
        return ['--head'];
    }

    return upper === IMPLIED_METHOD[body.type] ? [] : [`-X ${quote(method)}`];
}

/** Brackets or braces after the host: curl would expand them as ranges, instead of sending them. */
const GLOBBED = /^[^:/?#]+:\/\/[^/?#]*[/?#].*[[\]{}]/;

function globLines({ url }: SnippetRequest): string[] {
    return GLOBBED.test(url) ? ['--globoff'] : [];
}

/** Curl stops at the first redirect, and turns a POST into a GET on a 301 or a 302, unless told. */
function redirectLines({ keepMethodOnRedirect, maxRedirects }: SnippetSettings): string[] {
    return [
        '-L',
        ...(maxRedirects === undefined ? [] : [`--max-redirs ${String(maxRedirects)}`]),
        ...(keepMethodOnRedirect === true ? ['--post301', '--post302'] : []),
    ];
}

/**
 * What the request set that curl does only when told: follow, give up in time, trust any
 * certificate. A setting the request left to the app stays unsaid, as it stays out of its file.
 */
function settingLines(settings: SnippetSettings): string[] {
    const timeoutMs = settings.timeoutMs ?? 0;

    return [
        ...(settings.followRedirects === true ? redirectLines(settings) : []),
        ...(timeoutMs > 0 ? [`--max-time ${String(timeoutMs / 1000)}`] : []),
        ...(settings.validateTls === false ? ['--insecure'] : []),
    ];
}

/**
 * The request as a curl command for one shell, written the way DevTools copies it: the URL
 * first, one option per line, each line but the last continued in the manner of the shell.
 */
export function curlCommandOf(
    request: SnippetRequest,
    shell: CurlShell,
    settings: SnippetSettings,
): string {
    const quote = QUOTE_OF_SHELL[shell];
    const headers = headersOf(request.body.type, request.body, request.headers);
    const data = bodyLinesOf(request.body.type, request.body, quote);
    const lines = [
        `curl --url ${quote(request.url)}`,
        ...globLines(request),
        ...methodLines(request, quote, data.length > 0),
        ...headers.map((header) => headerLine(header, HEADER_QUOTE_OF_SHELL[shell])),
        ...data,
        ...settingLines(settings),
    ];

    return lines.join(`${CONTINUATION[shell]}\n  `);
}

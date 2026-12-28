import { joinedHeaders } from './joined-headers.js';
import type {
    SnippetBody,
    SnippetBodyOf,
    SnippetFormField,
    SnippetHeader,
    SnippetRequest,
} from './snippet-request.js';
import { isContentType, withContentType } from './content-type-header.js';
import { fileNameOf } from './file-name-of.js';
import { partTypeOf } from './part-type-of.js';

export type JavascriptClient = 'fetch' | 'axios';

/** What a body adds: imports, lines before the options, its value, and the headers it keeps. */
type Written = { imports: string[]; lines: string[]; body: string[]; headers: SnippetHeader[] };

/** How a client is told the request: what it imports, where the URL and the body go, the call. */
type Client = {
    imports: string[];
    bodyKey: string;
    url: (url: string) => string[];
    call: (url: string) => string[];
    keep: (body: SnippetBody, headers: SnippetHeader[]) => string[];
};

const READ_FILE = 'import { openAsBlob } from "node:fs";';

/**
 * A string as JSON writes it, which is a JavaScript literal: every quote, backslash and control
 * character escaped, so a value of a collection someone else wrote never closes it.
 */
function quote(text: string): string {
    return JSON.stringify(text);
}

/** `FormData` gives a text no type: one that names it goes as a blob, the standard way. */
function textAppend(field: SnippetFormField): string {
    const type = partTypeOf(field);
    const sent =
        type === undefined
            ? quote(field.value)
            : `new Blob([${quote(field.value)}], { type: ${quote(type)} })`;

    return `form.append(${quote(field.name)}, ${sent});`;
}

function fileAppend(field: SnippetFormField): string {
    const { name, value } = field;
    const type = partTypeOf(field);
    const options = type === undefined ? '' : `, { type: ${quote(type)} }`;

    return `form.append(${quote(name)}, await openAsBlob(${quote(value)}${options}), ${quote(fileNameOf(value))});`;
}

const APPEND_OF_FIELD: Readonly<
    Record<SnippetFormField['kind'], (field: SnippetFormField) => string>
> = {
    text: textAppend,
    file: fileAppend,
};

/** The client writes the multipart header of a form itself, with its own boundary. */
const WRITTEN_OF_BODY: {
    [T in SnippetBody['type']]: (body: SnippetBodyOf<T>, headers: SnippetHeader[]) => Written;
} = {
    none: (_body, headers) => ({ imports: [], lines: [], body: [], headers }),
    text: (body, headers) => ({
        imports: [],
        lines: [],
        body: [quote(body.text)],
        headers: withContentType(headers, body.contentType),
    }),
    urlencoded: (body, headers) => ({
        imports: [],
        lines: [],
        body: [`new URLSearchParams(${JSON.stringify(body.fields)})`],
        headers,
    }),
    form: (body, headers) => ({
        imports: body.fields.some((field) => field.kind === 'file') ? [READ_FILE] : [],
        lines: [
            'const form = new FormData();',
            ...body.fields.map((field) => APPEND_OF_FIELD[field.kind](field)),
            '',
        ],
        body: ['form'],
        headers: headers.filter((header) => !isContentType(header)),
    }),
};

function writtenOf<T extends SnippetBody['type']>(
    type: T,
    body: SnippetBodyOf<T>,
    headers: SnippetHeader[],
): Written {
    return WRITTEN_OF_BODY[type](body, headers);
}

function parsesAsJson(text: string): boolean {
    try {
        JSON.parse(text);
    } catch {
        return false;
    }

    return true;
}

/** axios wraps in quotes a JSON body it cannot parse, and trims one it can. */
function keptByAxios(body: SnippetBody, headers: SnippetHeader[]): string[] {
    if (body.type !== 'text') {
        return [];
    }

    const type = headers.find(isContentType)?.[1] ?? body.contentType;
    const rewritten = !parsesAsJson(body.text) || body.text.trim() !== body.text;

    return type.includes('application/json') && rewritten
        ? ['transformRequest: [(data) => data]']
        : [];
}

const CLIENTS: Readonly<Record<JavascriptClient, Client>> = {
    fetch: {
        imports: [],
        bodyKey: 'body',
        url: () => [],
        keep: () => [],
        call: (url) => [
            `const response = await fetch(${quote(url)}, options);`,
            '',
            'console.log(await response.text());',
        ],
    },
    axios: {
        imports: ['import axios from "axios";'],
        bodyKey: 'data',
        url: (url) => [`url: ${quote(url)}`],
        keep: keptByAxios,
        call: () => [
            'const response = await axios.request(options);',
            '',
            'console.log(response.data);',
        ],
    },
};

function headersProperty(headers: SnippetHeader[]): string[] {
    if (headers.length === 0) {
        return [];
    }

    const entries = headers.map(([name, value]) => `    ${quote(name)}: ${quote(value)}`);

    return [`headers: {\n${entries.join(',\n')}\n  }`];
}

/**
 * The request as JavaScript, written here rather than by the snippet library: the library
 * leaves a backslash of the value as it came, and one before a quote closes the literal and runs
 * what follows. Its form also sent a file's path as text instead of the file.
 */
export function javascriptCommandOf(request: SnippetRequest, client: JavascriptClient): string {
    const { imports, bodyKey, url, call, keep } = CLIENTS[client];
    const written = writtenOf(request.body.type, request.body, request.headers);
    const properties = [
        `method: ${quote(request.method)}`,
        ...url(request.url),
        ...headersProperty(joinedHeaders(written.headers)),
        ...written.body.map((value) => `${bodyKey}: ${value}`),
        ...keep(request.body, request.headers),
    ];
    const allImports = [...imports, ...written.imports];
    const head = allImports.length === 0 ? [] : [...allImports, ''];

    return [
        ...head,
        ...written.lines,
        'const options = {',
        properties.map((property) => `  ${property}`).join(',\n'),
        '};',
        '',
        ...call(request.url),
    ].join('\n');
}

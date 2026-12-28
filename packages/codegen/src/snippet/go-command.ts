import type {
    SnippetBody,
    SnippetBodyOf,
    SnippetHeader,
    SnippetRequest,
} from './snippet-request.js';
import { urlencodedOf } from './urlencoded-of.js';
import { isContentType, withContentType } from './content-type-header.js';
import { formImports, partLines } from './go-form.js';
import { alignedFields, headerQuote, quote } from './go-literal.js';

/** What the request kept of its own about the wire: whole seconds, and whether to trust any cert. */
export type GoOptions = { timeoutSeconds: number | undefined; insecureSkipVerify: boolean };

/**
 * What a body adds: imports, lines before the request, what the request reads (`nil` for none),
 * the headers it keeps, and the lines that come after the headers.
 */
type Written = {
    imports: string[];
    lines: string[];
    payload: string;
    headers: SnippetHeader[];
    after: string[];
};

/** The client the call goes through: what it imports, the blocks that build it, its name. */
type Client = { imports: string[]; blocks: string[][]; name: string };

const URLENCODED = 'application/x-www-form-urlencoded';

/** The writer chooses the boundary, so the type of the request goes out of the headers. */
const WRITTEN_OF_BODY: {
    [T in SnippetBody['type']]: (body: SnippetBodyOf<T>, headers: SnippetHeader[]) => Written;
} = {
    none: (_body, headers) => ({ imports: [], lines: [], payload: 'nil', headers, after: [] }),
    text: (body, headers) => ({
        imports: ['strings'],
        lines: [`payload := strings.NewReader(${quote(body.text)})`],
        payload: 'payload',
        headers: withContentType(headers, body.contentType),
        after: [],
    }),
    urlencoded: (body, headers) => ({
        imports: ['strings'],
        lines: [`payload := strings.NewReader(${quote(urlencodedOf(body.fields))})`],
        payload: 'payload',
        headers: withContentType(headers, URLENCODED),
        after: [],
    }),
    form: (body, headers) => ({
        imports: formImports(body.fields),
        lines: [
            'payload := &bytes.Buffer{}',
            'writer := multipart.NewWriter(payload)',
            '',
            ...partLines(body.fields),
            '',
            '_ = writer.Close()',
        ],
        payload: 'payload',
        headers: headers.filter((header) => !isContentType(header)),
        after: ['req.Header.Add("Content-Type", writer.FormDataContentType())'],
    }),
};

function writtenOf<T extends SnippetBody['type']>(
    type: T,
    body: SnippetBodyOf<T>,
    headers: SnippetHeader[],
): Written {
    return WRITTEN_OF_BODY[type](body, headers);
}

/** Go drops one of these left among the headers: the request has a field of its own for it. */
const FIELD_OF_HEADER: ReadonlyMap<string, string> = new Map([['host', 'req.Host']]);

function headerLine([name, value]: SnippetHeader): string {
    const field = FIELD_OF_HEADER.get(name.toLowerCase());

    return field === undefined
        ? `req.Header.Add(${quote(name)}, ${headerQuote(value)})`
        : `${field} = ${headerQuote(value)}`;
}

/** A timeout of zero is no timeout in Go, and so is one the request did not set. */
function timeoutFields(seconds: number | undefined): [string, string][] {
    return seconds !== undefined && Number.isInteger(seconds) && seconds > 0
        ? [['Timeout', `${String(seconds)} * time.Second`]]
        : [];
}

/** The default transport, cloned so its proxy and its limits stay, with the check turned off. */
const INSECURE_TRANSPORT = [
    'transport := http.DefaultTransport.(*http.Transport).Clone()',
    'transport.TLSClientConfig = &tls.Config{InsecureSkipVerify: true}',
];

const TRANSPORT_FIELD: [string, string] = ['Transport', 'transport'];

/** The default client unless an option asks for more than it does. */
function clientOf({ timeoutSeconds, insecureSkipVerify }: GoOptions): Client {
    const timeout = timeoutFields(timeoutSeconds);
    const fields = [...timeout, ...(insecureSkipVerify ? [TRANSPORT_FIELD] : [])];

    if (fields.length === 0) {
        return { imports: [], blocks: [], name: 'http.DefaultClient' };
    }

    return {
        imports: [
            ...(timeout.length === 0 ? [] : ['time']),
            ...(insecureSkipVerify ? ['crypto/tls'] : []),
        ],
        blocks: [
            ...(insecureSkipVerify ? [INSECURE_TRANSPORT] : []),
            ['client := &http.Client{', ...alignedFields(fields), '}'],
        ],
        name: 'client',
    };
}

/** Go refuses an import the program does not use, so each one is there for a reason. */
function importBlock(imports: string[]): string {
    const names = [...new Set(['fmt', 'io', 'net/http', ...imports])].sort();

    return ['import (', ...names.map((name) => `\t"${name}"`), ')'].join('\n');
}

function indented(lines: string[]): string {
    return lines.map((line) => (line === '' ? line : `\t${line}`)).join('\n');
}

/**
 * The request as Go's standard library, written here rather than by the snippet library: the
 * library puts the name of a header between quotes as it came, and one with a quote in it closes
 * the literal and runs what follows.
 */
export function goCommandOf(request: SnippetRequest, options: GoOptions): string {
    const written = writtenOf(request.body.type, request.body, request.headers);
    const client = clientOf(options);
    const blocks = [
        ...client.blocks,
        [`url := ${quote(request.url)}`],
        written.lines,
        [`req, _ := http.NewRequest(${quote(request.method)}, url, ${written.payload})`],
        [...written.headers.map(headerLine), ...written.after],
        [`res, _ := ${client.name}.Do(req)`],
        ['defer res.Body.Close()', 'body, _ := io.ReadAll(res.Body)'],
        ['fmt.Println(string(body))'],
    ];

    return [
        'package main',
        '',
        importBlock([...client.imports, ...written.imports]),
        '',
        'func main() {',
        blocks
            .filter((block) => block.length > 0)
            .map(indented)
            .join('\n\n'),
        '}',
    ].join('\n');
}

import type {
    SnippetBody,
    SnippetBodyOf,
    SnippetFormField,
    SnippetHeader,
    SnippetRequest,
} from './snippet-request.js';
import { isContentType } from './content-type-header.js';
import { fileNameOf } from './file-name-of.js';
import { partTypeOf } from './part-type-of.js';

/** What a body adds: the lines that build it, its variable if it has one, and the headers it keeps. */
type Written = { lines: string[]; body: string | undefined; headers: SnippetHeader[] };

/** How the builder is told the method, and whether OkHttp lets that method carry a body. */
type MethodCall = {
    keepsBody: boolean;
    call: (method: string, body: string | undefined) => string;
};

const EMPTY_BODY = 'RequestBody.create("", null)';
const OCTET_STREAM = 'application/octet-stream';

const ESCAPES: Readonly<Record<string, string>> = {
    '\\': '\\\\',
    '"': '\\"',
    '\n': '\\n',
    '\r': '\\r',
    '\t': '\\t',
    '\b': '\\b',
    '\f': '\\f',
};

/** Any other control character, as an octal escape of three digits so a digit after it stays text. */
function octalOf(char: string): string {
    return `\\${char.charCodeAt(0).toString(8).padStart(3, '0')}`;
}

function isControl(char: string): boolean {
    const code = char.charCodeAt(0);

    return code < 0x20 || code === 0x7f;
}

function escapedChar(char: string): string {
    return ESCAPES[char] ?? (isControl(char) ? octalOf(char) : char);
}

/**
 * A string as a Java literal. Every backslash is doubled, so a `"` of the value stays text:
 * Java reads a `\u` escape before it reads the literal, and only a backslash that is not itself
 * escaped can start one. No escape written here is a `\u`, for the same reason.
 */
function quote(text: string): string {
    return `"${Array.from(text, escapedChar).join('')}"`;
}

/** OkHttp writes the type of a body itself, from the body, and replaces a header that says one. */
function withoutContentType(headers: SnippetHeader[]): SnippetHeader[] {
    return headers.filter((header) => !isContentType(header));
}

/** The type the request already named wins over the one the body came with. */
function mediaTypeOf(headers: SnippetHeader[], contentType: string): string {
    return `MediaType.parse(${quote(headers.find(isContentType)?.[1] ?? contentType)})`;
}

/** A builder that adds one call per line, so a body of any size reads the same. */
function builderLines(start: string, calls: string[]): string[] {
    return [`RequestBody body = ${start}`, ...calls.map((call) => `  ${call}`), '  .build();', ''];
}

/** A text that names its type is a body of its own, its bytes as UTF-8 so OkHttp adds nothing. */
function textPart(field: SnippetFormField): string {
    const { name, value } = field;
    const type = partTypeOf(field);

    if (type === undefined) {
        return `.addFormDataPart(${quote(name)}, ${quote(value)})`;
    }

    const bytes = `${quote(value)}.getBytes(java.nio.charset.StandardCharsets.UTF_8)`;

    return `.addFormDataPart(${quote(name)}, null, RequestBody.create(${bytes}, MediaType.parse(${quote(type)})))`;
}

function filePart(field: SnippetFormField): string {
    const { name, value } = field;
    const type = partTypeOf(field) ?? OCTET_STREAM;

    return (
        `.addFormDataPart(${quote(name)}, ${quote(fileNameOf(value))}, ` +
        `RequestBody.create(new File(${quote(value)}), MediaType.parse(${quote(type)})))`
    );
}

const PART_OF_FIELD: Readonly<
    Record<SnippetFormField['kind'], (field: SnippetFormField) => string>
> = {
    text: textPart,
    file: filePart,
};

function noBody(headers: SnippetHeader[]): Written {
    return { lines: [], body: undefined, headers };
}

/** A multipart body needs a part to build, so a form without fields goes out empty. */
const WRITTEN_OF_BODY: {
    [T in SnippetBody['type']]: (body: SnippetBodyOf<T>, headers: SnippetHeader[]) => Written;
} = {
    none: (_body, headers) => noBody(headers),
    text: (body, headers) => ({
        lines: [
            `RequestBody body = RequestBody.create(${quote(body.text)}, ${mediaTypeOf(headers, body.contentType)});`,
            '',
        ],
        body: 'body',
        headers: withoutContentType(headers),
    }),
    urlencoded: (body, headers) => ({
        lines: builderLines(
            'new FormBody.Builder()',
            body.fields.map(([name, value]) => `.add(${quote(name)}, ${quote(value)})`),
        ),
        body: 'body',
        headers: withoutContentType(headers),
    }),
    form: (body, headers) => ({
        lines:
            body.fields.length === 0
                ? [`RequestBody body = ${EMPTY_BODY};`, '']
                : builderLines('new MultipartBody.Builder()', [
                      '.setType(MultipartBody.FORM)',
                      ...body.fields.map((field) => PART_OF_FIELD[field.kind](field)),
                  ]),
        body: 'body',
        headers: withoutContentType(headers),
    }),
};

function writtenOf<T extends SnippetBody['type']>(
    type: T,
    body: SnippetBodyOf<T>,
    headers: SnippetHeader[],
): Written {
    return WRITTEN_OF_BODY[type](body, headers);
}

/** OkHttp refuses a body on these two, and refuses none on the ones that write. */
const METHOD_CALLS: ReadonlyMap<string, MethodCall> = new Map<string, MethodCall>([
    ['GET', { keepsBody: false, call: () => '.get()' }],
    ['HEAD', { keepsBody: false, call: () => '.head()' }],
    ['POST', { keepsBody: true, call: (_m, body) => `.post(${body ?? EMPTY_BODY})` }],
    ['PUT', { keepsBody: true, call: (_m, body) => `.put(${body ?? EMPTY_BODY})` }],
    ['PATCH', { keepsBody: true, call: (_m, body) => `.patch(${body ?? EMPTY_BODY})` }],
    [
        'DELETE',
        {
            keepsBody: true,
            call: (_m, body) => (body === undefined ? '.delete()' : `.delete(${body})`),
        },
    ],
]);

/** Any other method goes by name, which OkHttp lets carry a body or none. */
const OTHER_METHOD: MethodCall = {
    keepsBody: true,
    call: (method, body) => `.method(${quote(method)}, ${body ?? 'null'})`,
};

function methodCallOf(method: string): MethodCall {
    return METHOD_CALLS.get(method.toUpperCase()) ?? OTHER_METHOD;
}

/**
 * The request as Java with OkHttp 4, written here rather than by the snippet library: the library
 * puts a header name and a content type between quotes as they came, so one with a quote in it
 * of a collection someone else wrote ends the literal and runs what follows when the code does.
 */
export function javaCommandOf(request: SnippetRequest): string {
    const { keepsBody, call } = methodCallOf(request.method);
    const written = keepsBody
        ? writtenOf(request.body.type, request.body, request.headers)
        : noBody(request.headers);

    return [
        'OkHttpClient client = new OkHttpClient();',
        '',
        ...written.lines,
        'Request request = new Request.Builder()',
        `  .url(${quote(request.url)})`,
        `  ${call(request.method, written.body)}`,
        ...written.headers.map(([name, value]) => `  .addHeader(${quote(name)}, ${quote(value)})`),
        '  .build();',
        '',
        'Response response = client.newCall(request).execute();',
    ].join('\n');
}

import type {
    SnippetBody,
    SnippetBodyOf,
    SnippetFormField,
    SnippetHeader,
    SnippetRequest,
} from './snippet-request.js';
import { isContentType } from './content-type-header.js';
import { fileNameOf, partNameOf } from './file-name-of.js';
import { partTypeOf } from './part-type-of.js';
import { goesAsLatin1 } from './latin-header.js';

/** The escapes C# names; every other control character goes as \uXXXX. */
const NAMED_ESCAPES: Readonly<Record<string, string | undefined>> = {
    '\\': '\\\\',
    '"': '\\"',
    '\n': '\\n',
    '\r': '\\r',
    '\t': '\\t',
    '\0': '\\0',
};

/** C0 and C1 controls, DEL, and the line separators C# also counts as the end of a line. */
function isControl(code: number): boolean {
    return code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029;
}

function escaped(char: string): string {
    const named = NAMED_ESCAPES[char];

    if (named !== undefined) {
        return named;
    }

    const code = char.charCodeAt(0);

    return isControl(code) ? `\\u${code.toString(16).padStart(4, '0')}` : char;
}

/**
 * A C# regular string literal. Each character is escaped on its own, so the backslash is never
 * doubled twice and a value of a collection someone else wrote cannot close the literal. Never a
 * verbatim `@"…"` string: it has no way to write a line break or a control character.
 */
function quote(text: string): string {
    return `"${Array.from(text, escaped).join('')}"`;
}

/** The content of one part, under the type its field names, if it names one. */
function partContent(content: string, field: SnippetFormField): string {
    const type = partTypeOf(field);

    return type === undefined
        ? content
        : `${content} { Headers = { ContentType = System.Net.Http.Headers.MediaTypeHeaderValue.Parse(${quote(type)}) } }`;
}

/** A text goes as typed; a file is opened from the path the field names. */
const PART_OF_FIELD: Readonly<
    Record<SnippetFormField['kind'], (field: SnippetFormField) => string>
> = {
    text: (field) =>
        `        { ${partContent(`new StringContent(${quote(field.value)})`, field)}, ${quote(partNameOf(field.name))} },`,
    file: (field) =>
        `        { ${partContent(`new StreamContent(File.OpenRead(${quote(field.value)}))`, field)}, ${quote(partNameOf(field.name))}, ${quote(partNameOf(fileNameOf(field.value)))} },`,
};

/**
 * What a body writes as `Content`. A list of pairs, not a dictionary, which throws on a name
 * given twice. The multipart content writes its own header, with its own boundary.
 */
const CONTENT_OF_BODY: {
    [T in SnippetBody['type']]: (body: SnippetBodyOf<T>) => string[];
} = {
    none: () => [],
    text: (body) => [`    Content = new StringContent(${quote(body.text)})`],
    urlencoded: (body) => [
        '    Content = new FormUrlEncodedContent(new List<KeyValuePair<string, string>>',
        '    {',
        ...body.fields.map(
            ([name, value]) =>
                `        new KeyValuePair<string, string>(${quote(name)}, ${quote(value)}),`,
        ),
        '    })',
    ],
    form: (body) => [
        '    Content = new MultipartFormDataContent',
        '    {',
        ...body.fields.map((field) => PART_OF_FIELD[field.kind](field)),
        '    }',
    ],
};

/** The type the content goes out with: the request's, else the one its text came with. */
const TYPE_OF_BODY: {
    [T in SnippetBody['type']]: (
        body: SnippetBodyOf<T>,
        named: string | undefined,
    ) => string | undefined;
} = {
    none: (_body, named) => named,
    text: (body, named) => named ?? body.contentType,
    urlencoded: (_body, named) => named,
    form: () => undefined,
};

function typeOf<T extends SnippetBody['type']>(
    type: T,
    body: SnippetBodyOf<T>,
    named: string | undefined,
): string | undefined {
    return TYPE_OF_BODY[type](body, named);
}

/** Content headers with no body to carry them get an empty one. */
function contentOf<T extends SnippetBody['type']>(
    type: T,
    body: SnippetBodyOf<T>,
    carries: boolean,
): string[] {
    const written = CONTENT_OF_BODY[type](body);
    const empty = written.length === 0 && carries;
    const lines = empty ? ['    Content = new ByteArrayContent(Array.Empty<byte>())'] : written;
    const last = lines.length - 1;

    return lines.map((line, index) => (index === last ? `${line},` : line));
}

/** The headers .NET keeps on the content of a message, and refuses on the message itself. */
const CONTENT_HEADERS = /* @__PURE__ */ new Set([
    'allow',
    'content-disposition',
    'content-encoding',
    'content-language',
    'content-length',
    'content-location',
    'content-md5',
    'content-range',
    'content-type',
    'expires',
    'last-modified',
]);

function isContentHeader([name]: SnippetHeader): boolean {
    return CONTENT_HEADERS.has(name.toLowerCase());
}

/** Added without .NET's check: a value it cannot read would throw, and the app sends it. */
function addedTo(target: string): (header: SnippetHeader) => string {
    return ([name, value]) => `${target}.TryAddWithoutValidation(${quote(name)}, ${quote(value)});`;
}

/** The type of the request takes the place of the one the content came with. */
function typeLines(contentType: string | undefined): string[] {
    if (contentType === undefined) {
        return [];
    }

    return [
        'request.Content.Headers.Remove("Content-Type");',
        addedTo('request.Content.Headers')(['Content-Type', contentType]),
    ];
}

/**
 * The content headers added by hand: the type goes apart, and HttpClient counts the length of
 * what it sends.
 */
function carriedOf(headers: SnippetHeader[]): SnippetHeader[] {
    return headers.filter(
        (header) =>
            isContentHeader(header) &&
            !isContentType(header) &&
            header[0].toLowerCase() !== 'content-length',
    );
}

/** HttpClient refuses a header past ASCII unless it is told how to write it. */
function clientLines(values: string[]): string[] {
    if (!goesAsLatin1(values.join(''))) {
        return ['var client = new HttpClient();'];
    }

    return [
        'var handler = new SocketsHttpHandler',
        '{',
        '    RequestHeaderEncodingSelector = (_, _) => System.Text.Encoding.Latin1,',
        '};',
        'var client = new HttpClient(handler);',
    ];
}

/**
 * The request as C# with HttpClient, written here rather than by the snippet library: the library
 * puts header names, urlencoded fields and multipart names raw inside `"…"`, so a header name of a
 * collection someone else wrote closes the literal and becomes code when the copied program runs.
 */
export function csharpCommandOf({ method, url, headers, body }: SnippetRequest): string {
    const own = headers.filter((header) => !isContentHeader(header));
    const carried = carriedOf(headers);
    const contentType = typeOf(body.type, body, headers.find(isContentType)?.[1]);
    const carries = carried.length > 0 || contentType !== undefined;

    return [
        ...clientLines([...headers.map(([, value]) => value), contentType ?? '']),
        'var request = new HttpRequestMessage',
        '{',
        `    Method = new HttpMethod(${quote(method)}),`,
        `    RequestUri = new Uri(${quote(url)}),`,
        ...contentOf(body.type, body, carries),
        '};',
        ...own.map(addedTo('request.Headers')),
        ...typeLines(contentType),
        ...carried.map(addedTo('request.Content.Headers')),
        '',
        'using (var response = await client.SendAsync(request))',
        '{',
        '    response.EnsureSuccessStatusCode();',
        '    var body = await response.Content.ReadAsStringAsync();',
        '    Console.WriteLine(body);',
        '}',
    ].join('\n');
}

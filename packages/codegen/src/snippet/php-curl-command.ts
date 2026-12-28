import type {
    SnippetBody,
    SnippetBodyOf,
    SnippetFormField,
    SnippetHeader,
    SnippetRequest,
} from './snippet-request.js';
import { urlencodedOf } from './urlencoded-of.js';
import { isContentType, withContentType } from './content-type-header.js';
import { fileNameOf, partNameOf } from './file-name-of.js';
import { goesAsLatin1 } from './latin-header.js';
import { partTypeOf } from './part-type-of.js';

/** What the request kept of its own about the wire, in the units curl counts. */
export type PhpCurlOptions = {
    timeoutSeconds?: number | undefined;
    maxRedirects?: number | undefined;
};

/**
 * What a body adds: lines before the call, the lines of its post fields, the headers it goes out
 * with, and the ones that are already PHP.
 */
type Written = {
    before: string[];
    fields: string[];
    headers: SnippetHeader[];
    expressions: string[];
};

const URLENCODED = 'application/x-www-form-urlencoded';

const CLOSING = [
    '$response = curl_exec($curl);',
    '$err = curl_error($curl);',
    '',
    'if ($err) {',
    "  echo 'cURL Error #:' . $err;",
    '} else {',
    '  echo $response;',
    '}',
];

/**
 * A literal that expands nothing. A double-quoted string would run a `{${…}}` of the value: in
 * single quotes only the backslash and the quote mean anything, each behind a backslash.
 */
function quote(text: string): string {
    return `'${text.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
}

/** Curl names a file in a form by the whole path given, unless it is told another name. */
function curlFile(field: SnippetFormField): string {
    const path = field.value;
    const name = fileNameOf(path);
    const type = partTypeOf(field);
    const mime = type === undefined ? 'null' : quote(type);

    if (name !== path) {
        return `new CURLFile(${quote(path)}, ${mime}, ${quote(name)})`;
    }

    return type === undefined
        ? `new CURLFile(${quote(path)})`
        : `new CURLFile(${quote(path)}, ${mime})`;
}

/** A text goes as typed; a file is read from the path the field names. */
const FIELD_VALUE: Readonly<Record<SnippetFormField['kind'], (field: SnippetFormField) => string>> =
    {
        text: ({ value }) => quote(value),
        file: curlFile,
    };

function disposition(name: string): string {
    return `name="${partNameOf(name)}"`;
}

/** What joins the type a field names to the header of its part. */
function typeJoined(type: string): string {
    return ` . "\\r\\nContent-Type: " . ${quote(type)}`;
}

function textPart(field: SnippetFormField): string {
    const type = partTypeOf(field);
    const typed = type === undefined ? '' : typeJoined(type);

    return `  [${quote(disposition(field.name))}${typed}, ${quote(field.value)}],`;
}

function filePart(field: SnippetFormField): string {
    const { name, value } = field;
    const header = `${disposition(name)}; filename="${partNameOf(fileNameOf(value))}"`;
    const type = partTypeOf(field);
    const typed =
        type === undefined ? ' . "\\r\\nContent-Type: application/octet-stream"' : typeJoined(type);

    return `  [${quote(header)}${typed}, file_get_contents(${quote(value)})],`;
}

/** One part of a body written by hand: what its header says, and what it carries. */
const PART_OF_FIELD: Readonly<
    Record<SnippetFormField['kind'], (field: SnippetFormField) => string>
> = {
    text: textPart,
    file: filePart,
};

/** The fields of a form as curl takes them, from an array: it writes the boundary itself. */
function arrayForm(fields: SnippetFormField[], headers: SnippetHeader[]): Written {
    const lines = fields.map(
        (field) => `    ${quote(field.name)} => ${FIELD_VALUE[field.kind](field)},`,
    );

    return {
        before: [],
        fields: ['  CURLOPT_POSTFIELDS => [', ...lines, '  ],'],
        headers,
        expressions: [],
    };
}

/**
 * An array keeps one value per name and gives a text no type: a form that repeats a name, or
 * types a text, has its body written out.
 */
function writtenForm(fields: SnippetFormField[], headers: SnippetHeader[]): Written {
    return {
        before: [
            '$boundary = bin2hex(random_bytes(16));',
            '$parts = [',
            ...fields.map((field) => PART_OF_FIELD[field.kind](field)),
            '];',
            "$payload = '';",
            '',
            'foreach ($parts as [$part, $content]) {',
            '  $payload .= "--$boundary\\r\\nContent-Disposition: form-data; $part\\r\\n\\r\\n$content\\r\\n";',
            '}',
            '',
            '$payload .= "--$boundary--\\r\\n";',
            '',
        ],
        fields: ['  CURLOPT_POSTFIELDS => $payload,'],
        headers,
        expressions: ["'Content-Type: multipart/form-data; boundary=' . $boundary"],
    };
}

function formWritten(fields: SnippetFormField[], headers: SnippetHeader[]): Written {
    const repeats = new Set(fields.map((field) => field.name)).size < fields.length;
    const typed = fields.some((field) => field.kind === 'text' && partTypeOf(field) !== undefined);
    const kept = headers.filter((header) => !isContentType(header));

    return repeats || typed ? writtenForm(fields, kept) : arrayForm(fields, kept);
}

/** A body that is one text, under the type it is sent as. */
function textWritten(text: string, headers: SnippetHeader[], type: string): Written {
    return {
        before: [],
        fields: [`  CURLOPT_POSTFIELDS => ${quote(text)},`],
        headers: withContentType(headers, type),
        expressions: [],
    };
}

const WRITTEN_OF_BODY: {
    [T in SnippetBody['type']]: (body: SnippetBodyOf<T>, headers: SnippetHeader[]) => Written;
} = {
    none: (_body, headers) => ({ before: [], fields: [], headers, expressions: [] }),
    text: (body, headers) => textWritten(body.text, headers, body.contentType),
    urlencoded: (body, headers) => textWritten(urlencodedOf(body.fields), headers, URLENCODED),
    form: (body, headers) => formWritten(body.fields, headers),
};

function writtenOf<T extends SnippetBody['type']>(
    type: T,
    body: SnippetBodyOf<T>,
    headers: SnippetHeader[],
): Written {
    return WRITTEN_OF_BODY[type](body, headers);
}

function optionLine(name: string, value: number | undefined): string[] {
    return value === undefined ? [] : [`  ${name} => ${String(value)},`];
}

/** The file is UTF-8 and the app writes a byte per character: PHP converts the line. */
function headerLiteral(line: string): string {
    return goesAsLatin1(line) ? `iconv('UTF-8', 'ISO-8859-1', ${quote(line)})` : quote(line);
}

/** An empty value is sent with `;`: with `:` curl would leave the header out. */
function headerLines({ headers, expressions }: Written): string[] {
    const written = headers.map(([name, value]) =>
        headerLiteral(value === '' ? `${name};` : `${name}: ${value}`),
    );
    const lines = [...written, ...expressions].map((header) => `    ${header},`);

    return lines.length === 0 ? [] : ['  CURLOPT_HTTPHEADER => [', ...lines, '  ],'];
}

/** Without `NOBODY` curl waits for the body of a HEAD; with it, curl sends none of its own. */
const LINES_OF_METHOD: ReadonlyMap<string, string[]> = new Map([
    ['HEAD', ['  CURLOPT_NOBODY => true,']],
]);

function methodLines(method: string): string[] {
    return LINES_OF_METHOD.get(method.toUpperCase()) ?? [];
}

/**
 * The request as PHP curl, written here rather than by the snippet library: the library puts
 * values in double quotes, where a `{${…}}` in a header of a collection someone else wrote runs
 * when the copied code does.
 */
export function phpCurlCommandOf(request: SnippetRequest, options: PhpCurlOptions): string {
    const written = writtenOf(request.body.type, request.body, request.headers);
    const settings = [
        `  CURLOPT_URL => ${quote(request.url)},`,
        '  CURLOPT_RETURNTRANSFER => true,',
        "  CURLOPT_ENCODING => '',",
        ...optionLine('CURLOPT_MAXREDIRS', options.maxRedirects),
        ...optionLine('CURLOPT_TIMEOUT', options.timeoutSeconds),
        '  CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,',
        `  CURLOPT_CUSTOMREQUEST => ${quote(request.method)},`,
        ...(written.fields.length === 0 ? methodLines(request.method) : []),
        ...written.fields,
        ...headerLines(written),
    ];

    return [
        '<?php',
        '',
        ...written.before,
        '$curl = curl_init();',
        '',
        'curl_setopt_array($curl, [',
        ...settings,
        ']);',
        '',
        ...CLOSING,
    ].join('\n');
}

import { joinedHeaders } from './joined-headers.js';
import type {
    SnippetBody,
    SnippetBodyOf,
    SnippetFormField,
    SnippetHeader,
    SnippetRequest,
} from './snippet-request.js';
import { urlencodedOf } from './urlencoded-of.js';
import { isContentType } from './content-type-header.js';
import { fileNameOf, partNameOf } from './file-name-of.js';
import { partTypeOf } from './part-type-of.js';
import { passesPowershellCheck } from './powershell-header-check.js';

/**
 * What a body adds: lines before the call, arguments of the call, the headers it keeps, and the
 * type it names with `-ContentType`.
 */
type Written = {
    lines: string[];
    args: string[];
    headers: SnippetHeader[];
    contentType?: string;
};

const URLENCODED = 'application/x-www-form-urlencoded';

/** The methods `-Method` takes by name; any other goes by `-CustomMethod`. */
const LISTED_METHODS = new Set([
    'GET',
    'HEAD',
    'POST',
    'PUT',
    'DELETE',
    'TRACE',
    'OPTIONS',
    'MERGE',
    'PATCH',
]);

/** What PowerShell reads as a single quote: the plain one and four typographic ones. */
const SINGLE_QUOTES = /['‘’‚‛]/g;

/**
 * A literal that expands nothing. A double-quoted string would run a `$(…)` of the value: in
 * single quotes only a quote means anything, and a doubled one is itself.
 */
function quote(text: string): string {
    return `'${text.replace(SINGLE_QUOTES, '$&$&')}'`;
}

/** The type the request named for its body, or the one the body has. */
function contentTypeOf(headers: SnippetHeader[], fallback: string): string {
    return headers.find(isContentType)?.[1] ?? fallback;
}

function withoutContentType(headers: SnippetHeader[]): SnippetHeader[] {
    return headers.filter((header) => !isContentType(header));
}

/** A text goes as typed; a file is read from the path the field names. */
const FIELD_VALUE: Readonly<Record<SnippetFormField['kind'], (value: string) => string>> = {
    text: quote,
    file: (value) => `Get-Item -LiteralPath ${quote(value)}`,
};

/** Inside an array a command needs its parentheses, or its arguments run into the next value. */
const ITEM_VALUE: Readonly<Record<SnippetFormField['kind'], (value: string) => string>> = {
    text: quote,
    file: (value) => `(${FIELD_VALUE.file(value)})`,
};

/** A name given once sends its value; given twice, every value, as an array. */
function entryValue(fields: SnippetFormField[]): string {
    const [only] = fields;

    if (fields.length === 1 && only !== undefined) {
        return FIELD_VALUE[only.kind](only.value);
    }

    return `@(${fields.map((field) => ITEM_VALUE[field.kind](field.value)).join(', ')})`;
}

/** As an argument of `Add`, a command needs its parentheses too. */
function addedValue(fields: SnippetFormField[]): string {
    const [only] = fields;

    return fields.length === 1 && only !== undefined
        ? ITEM_VALUE[only.kind](only.value)
        : entryValue(fields);
}

/** A hashtable takes `id` and `ID` for one key: such a form goes in a dictionary that does not. */
function dictionaryLines(named: ReadonlyMap<string, SnippetFormField[]>): string[] {
    return [
        '$form = [System.Collections.Specialized.OrderedDictionary]::new()',
        ...[...named].map(([name, each]) => `$form.Add(${quote(name)}, ${addedValue(each)})`),
    ];
}

function formLines(fields: SnippetFormField[]): string[] {
    const named = new Map<string, SnippetFormField[]>();

    for (const field of fields) {
        const name = partNameOf(field.name);

        named.set(name, [...(named.get(name) ?? []), field]);
    }

    if (new Set([...named.keys()].map((name) => name.toLowerCase())).size < named.size) {
        return dictionaryLines(named);
    }

    const entries = [...named].map(([name, each]) => `    ${quote(name)} = ${entryValue(each)}`);

    return ['$form = [ordered]@{', ...entries, '}'];
}

const CONTENT_OF_FIELD: Readonly<Record<SnippetFormField['kind'], (value: string) => string>> = {
    text: (value) => `[System.Net.Http.StringContent]::new(${quote(value)})`,
    file: (value) =>
        `[System.Net.Http.StreamContent]::new((${FIELD_VALUE.file(value)}).OpenRead())`,
};

/** What a part goes as when its field names nothing: what `-Form` gives a file. */
const UNNAMED_TYPE: Readonly<Record<SnippetFormField['kind'], string | undefined>> = {
    text: undefined,
    file: 'application/octet-stream',
};

/** The name a part is sent under as a file: only a file has one. */
const SENT_NAME: Readonly<Record<SnippetFormField['kind'], (value: string) => string[]>> = {
    text: () => [],
    file: (value) => [quote(partNameOf(fileNameOf(value)))],
};

function partLines(field: SnippetFormField, index: number): string[] {
    const at = `$part${String(index + 1)}`;
    const type = partTypeOf(field) ?? UNNAMED_TYPE[field.kind];
    const file = SENT_NAME[field.kind](field.value);
    const typed =
        type === undefined
            ? []
            : [
                  `${at}.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse(${quote(type)})`,
              ];

    return [
        `${at} = ${CONTENT_OF_FIELD[field.kind](field.value)}`,
        ...typed,
        `$form.Add(${[at, quote(partNameOf(field.name)), ...file].join(', ')})`,
    ];
}

/** `-Form` gives a part no type of its own: a form that names one is built by hand. */
function formWritten(fields: SnippetFormField[]): Pick<Written, 'lines' | 'args'> {
    if (fields.every((field) => partTypeOf(field) === undefined)) {
        return { lines: formLines(fields), args: ['-Form $form'] };
    }

    const start = '$form = [System.Net.Http.MultipartFormDataContent]::new()';

    return { lines: [start, ...fields.flatMap(partLines)], args: ['-Body $form'] };
}

/** `-Form` writes the multipart header itself, with its own boundary. */
const WRITTEN_OF_BODY: {
    [T in SnippetBody['type']]: (body: SnippetBodyOf<T>, headers: SnippetHeader[]) => Written;
} = {
    none: (_body, headers) => ({ lines: [], args: [], headers }),
    text: (body, headers) => {
        const contentType = contentTypeOf(headers, body.contentType);

        return {
            lines: [],
            args: [`-ContentType ${quote(contentType)}`, `-Body ${quote(body.text)}`],
            headers: withoutContentType(headers),
            contentType,
        };
    },
    urlencoded: (body, headers) => {
        const contentType = contentTypeOf(headers, URLENCODED);

        return {
            lines: [],
            args: [
                `-ContentType ${quote(contentType)}`,
                `-Body ${quote(urlencodedOf(body.fields))}`,
            ],
            headers: withoutContentType(headers),
            contentType,
        };
    },
    form: (body, headers) => ({
        ...formWritten(body.fields),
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

function methodArgOf(method: string): string {
    const flag = LISTED_METHODS.has(method.toUpperCase()) ? '-Method' : '-CustomMethod';

    return `${flag} ${quote(method)}`;
}

/** The check is turned off only for a request with a header that may not pass it. */
function uncheckedArgs(headers: SnippetHeader[], contentType: string | undefined): string[] {
    const sent: SnippetHeader[] =
        contentType === undefined ? headers : [...headers, ['Content-Type', contentType]];

    return sent.every(passesPowershellCheck) ? [] : ['-SkipHeaderValidation'];
}

/**
 * The request as `Invoke-WebRequest`, written here rather than by the snippet library: the
 * library puts values in double quotes, where a `$(…)` in a header of a collection someone else
 * wrote runs when the copied code does.
 */
export function powershellCommandOf(request: SnippetRequest): string {
    const written = writtenOf(request.body.type, request.body, request.headers);
    const headers = joinedHeaders(written.headers);
    const headerLines = headers.map(
        ([name, value]) => `$headers.Add(${quote(name)}, ${quote(value)})`,
    );
    const call = [
        '$response = Invoke-WebRequest',
        `-Uri ${quote(request.url)}`,
        methodArgOf(request.method),
        ...(headers.length === 0 ? [] : ['-Headers $headers']),
        ...written.args,
        ...uncheckedArgs(headers, written.contentType),
    ];
    const opening = headers.length === 0 ? [] : ['$headers = @{}', ...headerLines];

    return [...opening, ...written.lines, call.join(' ')].join('\n');
}

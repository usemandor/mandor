import { fileNameOf, partNameOf } from './file-name-of.js';
import { alignedFields, quote } from './go-literal.js';
import { partTypeOf } from './part-type-of.js';
import type { SnippetFormField } from './snippet-request.js';

/** `WriteField` and `CreateFormFile` fix the type: a part that names its own is opened whole. */
function createPart(index: number, disposition: string, type: string): string[] {
    return [
        `part${String(index)}, _ := writer.CreatePart(textproto.MIMEHeader{`,
        ...alignedFields([
            ['"Content-Disposition"', `{${quote(disposition)}}`],
            ['"Content-Type"', `{${quote(type)}}`],
        ]),
        '})',
    ];
}

function textLines(field: SnippetFormField, index: number): string[] {
    const { name, value } = field;
    const type = partTypeOf(field);

    if (type === undefined) {
        return [`_ = writer.WriteField(${quote(name)}, ${quote(value)})`];
    }

    return [
        ...createPart(index, `form-data; name="${partNameOf(name)}"`, type),
        `_, _ = part${String(index)}.Write([]byte(${quote(value)}))`,
    ];
}

function partOfFile(field: SnippetFormField, index: number): string[] {
    const { name, value } = field;
    const type = partTypeOf(field);

    if (type === undefined) {
        return [
            `part${String(index)}, _ := writer.CreateFormFile(${quote(name)}, ${quote(fileNameOf(value))})`,
        ];
    }

    const file = partNameOf(fileNameOf(value));

    return createPart(index, `form-data; name="${partNameOf(name)}"; filename="${file}"`, type);
}

function fileLines(field: SnippetFormField, index: number): string[] {
    return [
        `file${String(index)}, _ := os.Open(${quote(field.value)})`,
        `defer file${String(index)}.Close()`,
        ...partOfFile(field, index),
        `_, _ = io.Copy(part${String(index)}, file${String(index)})`,
    ];
}

/** A text goes as typed; a file is opened from the path the field names and copied in. */
const LINES_OF_FIELD: Readonly<
    Record<SnippetFormField['kind'], (field: SnippetFormField, index: number) => string[]>
> = {
    text: textLines,
    file: fileLines,
};

/** What a form imports beside the client. */
export function formImports(fields: SnippetFormField[]): string[] {
    const typed = fields.some((field) => partTypeOf(field) !== undefined);
    const files = fields.some((field) => field.kind === 'file');

    return [
        'bytes',
        'mime/multipart',
        ...(typed ? ['net/textproto'] : []),
        ...(files ? ['os'] : []),
    ];
}

/** The lines that add every field to the writer, in the order of the form. */
export function partLines(fields: SnippetFormField[]): string[] {
    return fields.flatMap((field, index) => LINES_OF_FIELD[field.kind](field, index));
}

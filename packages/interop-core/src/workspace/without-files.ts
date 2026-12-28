/**
 * A request as it leaves in a document or arrives from one: a file field travels as its shape, and
 * the binary body as its kind. Which file, or where it was, is for each person to choose in the
 * app. Only a workspace of an older version wrote a path there.
 */
type Fields = Record<string, unknown>;

function isFields(value: unknown): value is Fields {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fieldWithoutFile(field: unknown): unknown {
    if (!isFields(field) || field['kind'] !== 'file') {
        return field;
    }

    return { ...field, value: '' };
}

function formWithoutFiles(body: Fields): Fields {
    const { fields } = body;

    return Array.isArray(fields) ? { ...body, fields: fields.map(fieldWithoutFile) } : body;
}

/** A binary body writes no empty `file`: only an older version had anything to say there. */
function binaryWithoutFile(body: Fields): Fields {
    return Object.fromEntries(Object.entries(body).filter(([key]) => key !== 'file'));
}

const WITHOUT_FILES: ReadonlyMap<unknown, (body: Fields) => Fields> = new Map([
    ['binary', binaryWithoutFile],
    ['form', formWithoutFiles],
]);

function bodyWithoutFiles(body: unknown): unknown {
    if (!isFields(body)) {
        return body;
    }

    return WITHOUT_FILES.get(body['type'])?.(body) ?? body;
}

function withBodyCleared(holder: Fields): Fields {
    return 'body' in holder ? { ...holder, body: bodyWithoutFiles(holder['body']) } : holder;
}

function exampleWithoutFiles(example: unknown): unknown {
    if (!isFields(example) || !isFields(example['request'])) {
        return example;
    }

    return { ...example, request: withBodyCleared(example['request']) };
}

/** The request and its examples, with no file named in them. */
export function withoutFiles<T extends Fields>(request: T): T {
    const cleared = withBodyCleared(request);
    const { examples } = cleared;
    const kept = Array.isArray(examples) ? { examples: examples.map(exampleWithoutFiles) } : {};

    return { ...cleared, ...kept } as T;
}

/** A file a body names, and the form field that names it: a binary body has none. */
export type NamedFile = { file: string; key?: string };

function fileOfField(field: unknown): NamedFile[] {
    if (!isFields(field) || field['kind'] !== 'file') {
        return [];
    }

    const { key, value } = field;

    return typeof value === 'string' && value !== '' ? [{ file: value, key: String(key) }] : [];
}

function filesOfBody(body: unknown): NamedFile[] {
    if (!isFields(body)) {
        return [];
    }

    const { fields, file } = body;
    const ofFields = Array.isArray(fields) ? fields : [];
    const whole = typeof file === 'string' && file !== '' ? [{ file }] : [];

    return [...whole, ...ofFields.flatMap(fileOfField)];
}

/** The files a request and its examples name, each with the field that names it. */
export function fileRefsOf(request: Fields): NamedFile[] {
    const examples = Array.isArray(request['examples']) ? request['examples'] : [];
    const changed = examples.flatMap((example) =>
        isFields(example) && isFields(example['request']) ? [example['request']] : [],
    );

    return [request, ...changed].flatMap((holder) => filesOfBody(holder['body']));
}

/** The files a request or its examples name: only a workspace of an older version has any. */
export function filesNamedIn(request: Fields): string[] {
    return fileRefsOf(request).map(({ file }) => file);
}

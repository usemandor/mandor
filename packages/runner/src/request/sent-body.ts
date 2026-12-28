import type { RequestBody, SendableItem } from '@mandor/schema';
import {
    compileSchema,
    type CompiledSchema,
    loadSchemaChecker,
    type NamedSchemas,
    type SchemaIssue,
    validateValue,
} from '@mandor/validate';

import { judgedSchema } from '../named-model/judged-schema.js';
import {
    type ContractDifferences,
    differencesOf,
    uncheckedOf,
    type UncheckedPatterns,
} from './contract-differences.js';
import { type Judged, judgedText } from './judged-body.js';
import type { SentRequest } from './send-event.js';

/** What a schema judges of what left; `undefined` when it cannot be read. */
type Read = (sent: SentRequest, bytes: Uint8Array) => Promise<Judged | undefined>;

/** The texts of a form, read as the types its schema asks once it refuses them as texts. */
type Judge = (schema: CompiledSchema, value: unknown) => SchemaIssue[] | null;

const NUMBER = /^-?\d+(?:\.\d+)?$/u;

const BOOLEANS = new Map<unknown, boolean>([
    ['true', true],
    ['false', false],
]);

const COERCIONS: Record<string, (value: unknown) => unknown> = {
    integer: numberOf,
    number: numberOf,
    boolean: (value) => BOOLEANS.get(value),
    array: (value) => [value],
};

function numberOf(value: unknown): unknown {
    return typeof value === 'string' && NUMBER.test(value) ? Number(value) : undefined;
}

function json(_: SentRequest, bytes: Uint8Array): Promise<Judged> {
    return Promise.resolve(judgedText(new TextDecoder().decode(bytes)));
}

async function form(sent: SentRequest, bytes: Uint8Array): Promise<Judged | undefined> {
    const type = sent.headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? '';
    const read = new Response(bytes as BodyInit, { headers: { 'content-type': type } });
    const data = await read.formData().catch(() => undefined);

    if (data === undefined) {
        return undefined;
    }

    const fields = [...new Set(data.keys())].map((name) => {
        const values = data.getAll(name).map((v) => (typeof v === 'string' ? v : v.name));

        return [name, values.length === 1 ? values[0] : values] as const;
    });

    return { value: Object.fromEntries(fields) };
}

/** The place a pointer names, as the object that holds it and its key there. */
function holderOf(value: unknown, path: string) {
    const steps = path
        .split('/')
        .slice(1)
        .map((step) => step.replaceAll('~1', '/').replaceAll('~0', '~'));
    const key = steps.pop();
    const holder = steps.reduce<unknown>(
        (held, step) => (held as Record<string, unknown> | undefined)?.[step],
        value,
    ) as Record<string, unknown> | undefined;

    return holder === undefined || key === undefined ? undefined : { holder, key };
}

/** Reads one refused text as a type its rule asks; says whether it changed. */
function coerced(value: unknown, issue: SchemaIssue): boolean {
    if (issue.keyword !== 'type') {
        return false;
    }

    const place = holderOf(value, issue.path);

    if (place === undefined) {
        return false;
    }

    const wanted = String(issue.params['expected']).split(', ');
    const read = wanted.flatMap((type) => {
        const next = COERCIONS[type]?.(place.holder[place.key]);

        return next === undefined ? [] : [next];
    });

    if (read.length === 0) {
        return false;
    }

    place.holder[place.key] = read[0];

    return true;
}

function typedForm(schema: CompiledSchema, value: unknown): SchemaIssue[] | null {
    const issues = validateValue(schema, value);
    const changed = (issues ?? []).map((issue) => coerced(value, issue));

    return changed.includes(true) ? typedForm(schema, value) : issues;
}

type Format = { read: Read; judge: Judge };

const FORM_FORMAT: Format = { read: form, judge: typedForm };

/** The kinds of body a schema can judge, each read its own way. */
const FORMATS: Partial<Record<RequestBody['type'], Format>> = {
    json: { read: json, judge: validateValue },
    urlencoded: FORM_FORMAT,
    form: FORM_FORMAT,
};

/** The schema of a request that declares one worth judging, and how its body is read. */
function declared(item: SendableItem): { format: Format; text: string } | undefined {
    if (!('bodySchema' in item)) {
        return undefined;
    }

    const text = item.bodySchema ?? '';
    const format = FORMATS[item.body.type];

    if (format === undefined || text.trim() === '' || text.includes('{{')) {
        return undefined;
    }

    return { format, text };
}

/** How the body that left stands against its schema: the differences, or why it was not judged. */
type SentVerdict = ContractDifferences & UncheckedPatterns & { note?: string };

/** A body nobody checked is told as such: silence would read as one that meets its schema. */
function notJudged(note: string): SentVerdict {
    return { differences: [], note };
}

/** What the schema says of a value it reads; nothing when the value keeps the whole of it. */
function verdictOf(
    format: Format,
    schema: CompiledSchema,
    value: unknown,
    { text, missing }: ReturnType<typeof judgedSchema>,
): SentVerdict | undefined {
    const issues = format.judge(schema, value);

    if (issues === null) {
        return notJudged('The schema could not be applied to the body.');
    }

    const left = uncheckedOf(text);

    if (issues.length === 0 && left.uncheckedPatterns === undefined && missing === undefined) {
        return undefined;
    }

    const note = missing === undefined ? {} : { note: missing };

    return { ...differencesOf(issues, value), ...left, ...note };
}

/** The bytes judged: of a streamed body what was typed, since its files are part of no schema. */
function judgedBytes(body: SentRequest['bytes']): Uint8Array | undefined {
    return body instanceof Uint8Array ? body : body?.outline;
}

/**
 * How the body that left breaks the shape its request declares, told apart from the verdict on the
 * answer: a test may send a wrong body on purpose. JSON and forms are judged; nothing is said of a
 * body that meets the whole of its schema, or of one that is no JSON or form to read, and one that
 * could not be checked says why.
 */
export async function sentBodyContract(
    item: SendableItem,
    sent: SentRequest | undefined,
    models?: NamedSchemas,
): Promise<SentVerdict | undefined> {
    const asked = declared(item);
    const bytes = judgedBytes(sent?.bytes);

    if (asked === undefined || sent === undefined || bytes === undefined) {
        return undefined;
    }

    await loadSchemaChecker();

    const schema = judgedSchema(asked.text, models);
    const compiled = compileSchema(schema.text);
    const body = compiled.ok ? await asked.format.read(sent, bytes) : undefined;

    if (!compiled.ok || body === undefined || 'empty' in body) {
        return undefined;
    }

    return 'unchecked' in body
        ? notJudged(body.unchecked)
        : verdictOf(asked.format, compiled.schema, body.value, schema);
}

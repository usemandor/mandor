import {
    answeringExamples,
    type HttpResponse,
    type RequestExample,
    type SendableItem,
} from '@mandor/schema';
import {
    compileSchema,
    loadSchemaChecker,
    nestsTooDeep,
    type SchemaIssue,
    validateValue,
} from '@mandor/validate';
import { z } from 'zod';

import { differencesOf, WHOLE_BODY } from './contract-differences.js';

/**
 * How an answer stands against what its request documents: `undocumented` has no example of its
 * status, `no-schema` has one that wrote no shape, and `unchecked` says why it was not judged.
 */
const CONTRACT_RESULTS = ['matches', 'differs', 'undocumented', 'no-schema', 'unchecked'] as const;

export const responseContractSchema = z
    .object({
        result: z.enum(CONTRACT_RESULTS),
        /** The name of the example the answer was read against. */
        example: z.string().optional(),
        note: z.string().optional(),
        differences: z
            .array(z.object({ field: z.string(), expected: z.string(), got: z.string() }).strict())
            .optional(),
        /** How many differences are not listed. */
        more: z.number().int().positive().optional(),
    })
    .strict();

export type ResponseContract = z.infer<typeof responseContractSchema>;

/** What a schema judges, or why the body cannot be judged. */
type Judged = { value: unknown; note?: string } | { unchecked: string } | { empty: true };

const NOT_JSON = 'The body is not JSON: it was judged as a string.';

/** The examples of the status the answer came with, the ones that wrote a shape first. */
function exampleFor(item: SendableItem, status: number): RequestExample | undefined {
    const shaped = (example: RequestExample) => (example.schema ?? '').trim() !== '';
    const answers = [...item.examples]
        .sort((one, other) => Number(shaped(other)) - Number(shaped(one)))
        .map((example, at) => ({ example, key: String(at) }));

    return answeringExamples(answers, status, item.query)[0]?.example;
}

/** A body as the app compares it: JSON when it is, else the text itself. */
function judgedText(data: string): Judged {
    const text = data.replace(/^\u{FEFF}/u, '');

    if (text.trim() === '') {
        return { empty: true };
    }

    if (nestsTooDeep(text)) {
        return { unchecked: 'The body nests too deep to be judged.' };
    }

    try {
        return { value: JSON.parse(text) as unknown };
    } catch {
        return { value: text, note: NOT_JSON };
    }
}

function judged(response: HttpResponse): Judged {
    const { body } = response;

    if (body === null) {
        return { empty: true };
    }

    if (body.kind === 'stored') {
        return { unchecked: 'The body is too large to be judged: it went to disk.' };
    }

    if (body.encoding === 'base64') {
        return { unchecked: 'The body is not text.' };
    }

    return judgedText(body.text);
}

/**
 * The issues of a value against a schema, or none that can be told: a schema that refers to
 * itself for ever overflows the checker, and that is an answer about it, not a failed run.
 */
function issuesOf(judge: () => SchemaIssue[]): SchemaIssue[] | null {
    try {
        return judge();
    } catch {
        return null;
    }
}

/** The verdict of a schema that can be read on a body that can be judged. */
async function verdictOf(
    text: string,
    body: Exclude<Judged, { unchecked: string }>,
): Promise<Omit<ResponseContract, 'example'>> {
    await loadSchemaChecker();

    const compiled = compileSchema(text);

    if (!compiled.ok) {
        // Loaded above, a schema that does not compile has a message: it never waits.
        const reason = 'message' in compiled ? compiled.message : '';

        return { result: 'unchecked', note: reason };
    }

    if ('empty' in body) {
        const difference = { field: WHOLE_BODY, expected: 'a body', got: 'an empty body' };

        return { result: 'differs', differences: [difference] };
    }

    const issues = issuesOf(() => validateValue(compiled.schema, body.value));

    if (issues === null) {
        return { result: 'unchecked', note: 'The schema could not be applied to the answer.' };
    }

    const note = body.note === undefined ? {} : { note: body.note };

    return issues.length === 0
        ? { result: 'matches', ...note }
        : { result: 'differs', ...note, ...differencesOf(issues, body.value) };
}

/** A text —a frame on its way out— against the schema written for it. */
export async function textContract(
    schema: string,
    text: string,
): Promise<Omit<ResponseContract, 'example'>> {
    const body = judgedText(text);

    return 'unchecked' in body
        ? { result: 'unchecked', note: body.unchecked }
        : verdictOf(schema, body);
}

/**
 * The answer of a send against the example its request documents for that status, judged by the
 * schema of the example with the validator of the app. Headers and content type are not compared:
 * the schema is what the example promises of an answer. The whole body is judged, not the part
 * of it an agent is shown.
 */
export async function responseContract(
    item: SendableItem,
    response: HttpResponse,
): Promise<ResponseContract> {
    const example = exampleFor(item, response.status);

    if (example === undefined) {
        return { result: 'undocumented' };
    }

    const named = { example: example.name };
    const schema = example.schema ?? '';

    if (schema.trim() === '') {
        return { result: 'no-schema', ...named };
    }

    if ('method' in item && item.method.toUpperCase() === 'HEAD') {
        return { result: 'unchecked', ...named, note: 'A HEAD answer carries no body.' };
    }

    const body = judged(response);

    if ('unchecked' in body) {
        return { result: 'unchecked', ...named, note: body.unchecked };
    }

    return { ...(await verdictOf(schema, body)), ...named };
}

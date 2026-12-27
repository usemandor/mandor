import {
    answeringExamples,
    type HttpResponse,
    type RequestExample,
    type SendableItem,
} from '@mandor/schema';
import {
    compileSchema,
    loadSchemaChecker,
    type SchemaIssue,
    validateValue,
} from '@mandor/validate';
import { z } from 'zod';

import { differencesOf, undocumentedOf, WHOLE_BODY } from './contract-differences.js';
import { missingHeaders, typeDifference } from './header-contract.js';
import { type Judged, judgedText } from './judged-body.js';
import type { SentRequest } from './send-event.js';
import { sentBodyContract } from './sent-body.js';

/**
 * How an answer stands against what its request documents: `undocumented` has no example of its
 * status, `no-schema` has one that wrote no shape, and `unchecked` says why it was not judged.
 */
const CONTRACT_RESULTS = ['matches', 'differs', 'undocumented', 'no-schema', 'unchecked'] as const;

const differenceSchema = z
    .object({ field: z.string(), expected: z.string(), got: z.string() })
    .strict();

export const responseContractSchema = z
    .object({
        result: z.enum(CONTRACT_RESULTS),
        /** The name of the example the answer was read against. */
        example: z.string().optional(),
        note: z.string().optional(),
        differences: z.array(differenceSchema).optional(),
        /** How many differences are not listed. */
        more: z.number().int().positive().optional(),
        /** The fields that came and the schema does not name; the answer may match all the same. */
        undocumentedFields: z.array(z.string()).optional(),
        undocumentedMore: z.number().int().positive().optional(),
        /** The headers the example documents that did not come; alone they change no result. */
        missingHeaders: z.array(z.string()).optional(),
        /** How the body that left breaks the schema of its request; it changes no result. */
        sentBody: z
            .object({
                differences: z.array(differenceSchema),
                more: z.number().int().positive().optional(),
            })
            .strict()
            .optional(),
    })
    .strict();

export type ResponseContract = z.infer<typeof responseContractSchema>;

/** The examples of the status the answer came with, the ones that wrote a shape first. */
function exampleFor(item: SendableItem, status: number): RequestExample | undefined {
    const shaped = (example: RequestExample) => (example.schema ?? '').trim() !== '';
    const answers = [...item.examples]
        .sort((one, other) => Number(shaped(other)) - Number(shaped(one)))
        .map((example, at) => ({ example, key: String(at) }));

    return answeringExamples(answers, status, item.query)[0]?.example;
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

type Verdict = Omit<ResponseContract, 'example'>;

/** The verdict of a schema that can be read on a body that can be judged. */
async function verdictOf(
    text: string,
    body: Exclude<Judged, { unchecked: string }>,
): Promise<Verdict> {
    await loadSchemaChecker();

    const compiled = compileSchema(text);

    if (!compiled.ok) {
        // Loaded above, a schema that does not compile never waits: it says why.
        return { result: 'unchecked', ...('message' in compiled && { note: compiled.message }) };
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
    const extra = undocumentedOf(compiled.schema, body.value);

    return issues.length === 0
        ? { result: 'matches', ...note, ...extra }
        : { result: 'differs', ...note, ...differencesOf(issues, body.value), ...extra };
}

/** A text —a frame on its way out— against the schema written for it. */
export async function textContract(schema: string, text: string): Promise<Verdict> {
    const body = judgedText(text);

    return 'unchecked' in body
        ? { result: 'unchecked', note: body.unchecked }
        : verdictOf(schema, body);
}

/** What the body of an answer says of the schema its example wrote. */
async function bodyVerdict(
    item: SendableItem,
    example: RequestExample,
    response: HttpResponse,
): Promise<Verdict> {
    const schema = example.schema ?? '';

    if (schema.trim() === '') {
        return { result: 'no-schema' };
    }

    if ('method' in item && item.method.toUpperCase() === 'HEAD') {
        return { result: 'unchecked', note: 'A HEAD answer carries no body.' };
    }

    const body = judged(response);

    return 'unchecked' in body
        ? { result: 'unchecked', note: body.unchecked }
        : verdictOf(schema, body);
}

/** What the lines of an answer add to the verdict of its body. */
function withHeaders(verdict: Verdict, example: RequestExample, response: HttpResponse): Verdict {
    const type = typeDifference(example, response);
    const missing = missingHeaders(example, response);

    return {
        ...verdict,
        ...(type && { result: 'differs', differences: [type, ...(verdict.differences ?? [])] }),
        ...(missing.length > 0 && { missingHeaders: missing }),
    };
}

/**
 * The answer of a send against the example its request documents for that status: the body by the
 * schema of the example, with the validator of the app, and its content type by the one the example
 * declares. A documented header that did not come is named; no header value is compared. The whole
 * body is judged, not the part of it an agent is shown.
 */
export async function responseContract(
    item: SendableItem,
    response: HttpResponse,
    sent?: SentRequest,
): Promise<ResponseContract> {
    const sentBody = await sentBodyContract(item, sent);
    const beside = sentBody === undefined ? {} : { sentBody };
    const example = exampleFor(item, response.status);

    if (example === undefined) {
        return { result: 'undocumented', ...beside };
    }

    const verdict = await bodyVerdict(item, example, response);

    return { ...withHeaders(verdict, example, response), example: example.name, ...beside };
}

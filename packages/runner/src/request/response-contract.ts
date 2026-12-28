import {
    answeringExamples,
    type FolderChainLevel,
    type HttpResponse,
    type RequestExample,
    type RequestResponse,
    requestResponses,
    type SendableItem,
} from '@mandor/schema';
import {
    compileSchema,
    loadSchemaChecker,
    type NamedSchemas,
    type SchemaIssue,
    validateValue,
} from '@mandor/validate';
import { z } from 'zod';

import { judgedSchema } from '../named-model/judged-schema.js';
import { differencesOf, uncheckedOf, undocumentedOf, WHOLE_BODY } from './contract-differences.js';
import { missingHeaders, typeDifference } from './header-contract.js';
import { type Judged, judgedAnswer, judgedText } from './judged-body.js';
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

/** The patterns no engine checked, and the field each would have judged. */
const uncheckedShape = {
    uncheckedPatterns: z
        .array(z.object({ field: z.string(), pattern: z.string() }).strict())
        .optional(),
    uncheckedMore: z.number().int().positive().optional(),
};

export const responseContractSchema = z
    .object({
        result: z.enum(CONTRACT_RESULTS),
        /** The name of the example the answer was read against. */
        example: z.string().optional(),
        /** The collection or folder that wrote that example; absent when the request did. */
        from: z.string().optional(),
        note: z.string().optional(),
        differences: z.array(differenceSchema).optional(),
        /** How many differences are not listed. */
        more: z.number().int().positive().optional(),
        /** The fields that came and the schema does not name; the answer may match all the same. */
        undocumentedFields: z.array(z.string()).optional(),
        undocumentedMore: z.number().int().positive().optional(),
        ...uncheckedShape,
        /** The headers the example documents that did not come; alone they change no result. */
        missingHeaders: z.array(z.string()).optional(),
        /** How the body that left breaks the schema of its request; it changes no result. */
        sentBody: z
            .object({
                differences: z.array(differenceSchema),
                more: z.number().int().positive().optional(),
                ...uncheckedShape,
                /** Why the body was not judged: it is neither the shape asked nor another. */
                note: z.string().optional(),
            })
            .strict()
            .optional(),
    })
    .strict();

export type ResponseContract = z.infer<typeof responseContractSchema>;

function shaped(example: RequestExample): boolean {
    return (example.schema ?? '').trim() !== '';
}

/** Whether a request wrote the shape of any of its answers, or a level above it did for it. */
export function documentsAShape(
    item: SendableItem,
    chain: readonly FolderChainLevel[] = [],
): boolean {
    return requestResponses(chain, item).some(({ example }) => shaped(example));
}

/** The responses of the status the answer came with, the ones that wrote a shape first. */
function responseFor(
    item: SendableItem,
    status: number,
    chain: readonly FolderChainLevel[],
): RequestResponse<FolderChainLevel> | undefined {
    const answers = requestResponses(chain, item)
        .sort((one, other) => Number(shaped(other.example)) - Number(shaped(one.example)))
        .map(({ example, from }, at) => ({ example, from, key: String(at) }));

    return answeringExamples(answers, status, item.query)[0];
}

/** What the verdict names of the response it read the answer against. */
function readAgainst({ example, from }: RequestResponse<FolderChainLevel>) {
    return { example: example.name, ...(from !== null && { from: from.name }) };
}

type Verdict = Omit<ResponseContract, 'example' | 'from'>;

const PARTLY_CHECKED = 'What was checked matches; the patterns listed were not.';

type Schema = ReturnType<typeof judgedSchema>;

/** The sentences there are to say, as one note. */
function noteOf(...sentences: (string | undefined)[]): { note?: string } {
    const note = sentences.filter(Boolean).join(' ');

    return note === '' ? {} : { note };
}

/**
 * The verdict of the issues a body gave, with what was left out of the check: a body that broke
 * nothing that was looked at does not match while something was not.
 */
function verdictOfIssues(
    issues: SchemaIssue[],
    { value, note }: { value: unknown; note?: string },
    { text, skipped }: Schema,
): Verdict {
    const left = uncheckedOf(text);
    const told = { ...noteOf(note, skipped), ...left };

    if (issues.length > 0) {
        return { result: 'differs', ...told, ...differencesOf(issues, value) };
    }

    if (left.uncheckedPatterns !== undefined) {
        return { result: 'unchecked', ...told, ...noteOf(note, skipped, PARTLY_CHECKED) };
    }

    return { result: skipped === undefined ? 'matches' : 'unchecked', ...told };
}

/** The verdict of a schema that can be read on a body that can be judged. */
async function verdictOf(
    schema: Schema,
    body: Exclude<Judged, { unchecked: string }>,
): Promise<Verdict> {
    await loadSchemaChecker();

    const compiled = compileSchema(schema.text);

    if (!compiled.ok) {
        // Loaded above, a schema that does not compile never waits: it says why.
        return { result: 'unchecked', ...('message' in compiled && { note: compiled.message }) };
    }

    if ('empty' in body) {
        const difference = { field: WHOLE_BODY, expected: 'a body', got: 'an empty body' };

        return { result: 'differs', differences: [difference] };
    }

    const issues = validateValue(compiled.schema, body.value);

    if (issues === null) {
        return { result: 'unchecked', note: 'The schema could not be applied to the answer.' };
    }

    // The fields of a model that was not judged by would all read as undocumented.
    const extra = schema.skipped === undefined ? undocumentedOf(compiled.schema, body.value) : {};

    return { ...verdictOfIssues(issues, body, schema), ...extra };
}

/** A text —a frame on its way out— against the schema written for it. */
export async function textContract(
    schema: string,
    text: string,
    models?: NamedSchemas,
): Promise<Verdict> {
    const body = judgedText(text);

    return 'unchecked' in body
        ? { result: 'unchecked', note: body.unchecked }
        : verdictOf(judgedSchema(schema, models), body);
}

/** Whether the request asks with HEAD, whose answer carries no body to have a shape. */
export function asksWithHead(item: SendableItem): boolean {
    return 'method' in item && item.method.toUpperCase() === 'HEAD';
}

/** What a verdict reads besides the request and its answer. */
type Beside = {
    /** Where a body that went to disk is read back from. */
    root?: string | undefined;
    /** The models the schemas of the request call by name. */
    models?: NamedSchemas | undefined;
    /** The levels above the request, whose responses it takes. */
    chain?: readonly FolderChainLevel[] | undefined;
};

/** What the body of an answer says of the schema its example wrote. */
async function bodyVerdict(
    item: SendableItem,
    example: RequestExample,
    response: HttpResponse,
    { root, models }: Beside,
): Promise<Verdict> {
    const schema = example.schema ?? '';

    if (schema.trim() === '') {
        return { result: 'no-schema' };
    }

    if (asksWithHead(item)) {
        return { result: 'unchecked', note: 'A HEAD answer carries no body.' };
    }

    const body = await judgedAnswer(response, root);

    return 'unchecked' in body
        ? { result: 'unchecked', note: body.unchecked }
        : verdictOf(judgedSchema(schema, models), body);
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
 * The answer of a send against the example that documents that status, of its request or of a level
 * above it: the body by the
 * schema of the example, with the validator of the app, and its content type by the one the example
 * declares. A documented header that did not come is named; no header value is compared. The whole
 * body is judged, not the part of it an agent is shown, and one that went to disk is read back.
 */
export async function responseContract(
    item: SendableItem,
    response: HttpResponse,
    sent?: SentRequest,
    read: Beside = {},
): Promise<ResponseContract> {
    const sentBody = await sentBodyContract(item, sent, read.models);
    const beside = sentBody === undefined ? {} : { sentBody };
    const found = responseFor(item, response.status, read.chain ?? []);

    if (found === undefined) {
        return { result: 'undocumented', ...beside };
    }

    const { example } = found;
    const verdict = await bodyVerdict(item, example, response, read);

    return { ...withHeaders(verdict, example, response), ...readAgainst(found), ...beside };
}

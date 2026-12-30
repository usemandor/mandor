import {
    arrivedType,
    judgementRank,
    competingExamples,
    exampleType,
    type HttpResponse,
    type Judgement,
    type RequestExample,
    type SendableItem,
} from '@mandor/schema';
import type { NamedSchemas } from '@mandor/validate';
import { z } from 'zod';

import { judgedSchema } from '../named-model/judged-schema.js';
import { missingHeaders, typeDifference } from './header-contract.js';
import { type Judged, judgedAnswer } from './judged-body.js';
import { joinedNote, type SchemaVerdict, judgedBySchema } from './schema-verdict.js';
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
        /** Said when that example is a shared response of the workspace, which has its name. */
        shared: z.literal(true).optional(),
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

/** Whether a request wrote the shape of any of its answers. */
export function documentsAShape(item: SendableItem): boolean {
    return item.examples.some(shaped);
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
};

/** The examples of the request the answer competes for, by its status, params and type. */
function examplesFor(item: SendableItem, response: HttpResponse): RequestExample[] {
    const answers = item.examples.map((example, at) => ({ example, key: String(at) }));
    const given = { status: response.status, sent: item.query, type: arrivedType(response) };

    return competingExamples(answers, given).map(({ example }) => example);
}

/** The body as the examples will judge it, read once; nothing to read when none wrote a shape. */
async function bodyFor(
    item: SendableItem,
    examples: readonly RequestExample[],
    response: HttpResponse,
    root: string | undefined,
): Promise<Judged> {
    if (asksWithHead(item)) {
        return { unchecked: 'A HEAD answer carries no body.' };
    }

    return examples.some(shaped) ? judgedAnswer(response, root) : { empty: true };
}

/** What the body of an answer says of the schema an example wrote. */
async function bodyVerdict(
    example: RequestExample,
    body: Judged,
    models: NamedSchemas | undefined,
): Promise<SchemaVerdict> {
    const schema = example.schema ?? '';

    if (!shaped(example)) {
        return { result: 'no-schema' };
    }

    return 'unchecked' in body
        ? { result: 'unchecked', note: body.unchecked }
        : judgedBySchema(judgedSchema(schema, models), body, exampleType(example));
}

/** What the lines of an answer add to the verdict of its body. */
function withHeaders(
    verdict: SchemaVerdict,
    example: RequestExample,
    response: HttpResponse,
): SchemaVerdict {
    const type = typeDifference(example, response);
    const missing = missingHeaders(example, response);

    return {
        ...verdict,
        ...(type && { result: 'differs', differences: [type, ...(verdict.differences ?? [])] }),
        ...(missing.length > 0 && { missingHeaders: missing }),
    };
}

/** Which example judged, as a verdict says it. */
function judgedBy({ name, $ref }: RequestExample): Pick<ResponseContract, 'example' | 'shared'> {
    return { example: name, ...($ref !== undefined && { shared: true as const }) };
}

function judgementOf({ result, differences, more }: SchemaVerdict): Judgement {
    const judgements: Record<ResponseContract['result'], Judgement> = {
        differs: (differences?.length ?? 0) + (more ?? 0),
        matches: 'kept',
        'no-schema': 'kept',
        unchecked: 'unchecked',
        undocumented: 'kept',
    };

    return judgements[result];
}

type Tried = { example: RequestExample; verdict: SchemaVerdict };

function closer(best: Tried, next: Tried): Tried {
    const rank = judgementRank(judgementOf(next.verdict));

    return rank < judgementRank(judgementOf(best.verdict)) ? next : best;
}

/** The verdict that speaks for the answer; one that differs says how many examples it tried. */
function closest(tried: readonly Tried[]): ResponseContract {
    const { example, verdict } = tried.reduce(closer);
    const several = verdict.result === 'differs' && tried.length > 1;
    const told = several
        ? joinedNote(
              verdict.note,
              `None of the ${String(tried.length)} examples this answer may stand for matched; it is set against the closest.`,
          )
        : {};

    return { ...verdict, ...told, ...judgedBy(example) };
}

/**
 * The answer of a send against the examples that document it: the body by the schema of each,
 * with the validator of the app, and its content type by the one each declares. It matches when
 * it matches one. A documented header that did not come is named; no header value is compared.
 * The whole body is judged, not the part of it an agent is shown, and one that went to disk is
 * read back.
 */
export async function responseContract(
    item: SendableItem,
    response: HttpResponse,
    sent?: SentRequest,
    { root, models }: Beside = {},
): Promise<ResponseContract> {
    const sentBody = await sentBodyContract(item, sent, models);
    const beside = sentBody === undefined ? {} : { sentBody };
    const examples = examplesFor(item, response);

    if (examples.length === 0) {
        return { result: 'undocumented', ...beside };
    }

    const body = await bodyFor(item, examples, response, root);
    const tried = await Promise.all(
        examples.map(async (example) => {
            const verdict = await bodyVerdict(example, body, models);

            return { example, verdict: withHeaders(verdict, example, response) };
        }),
    );

    return { ...closest(tried), ...beside };
}

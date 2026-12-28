import { calledModels, textContract } from '@mandor/runner';
import {
    bodyTextOf,
    exampleKey,
    exampleKeys,
    type HttpResponse,
    parseCollectionItem,
    parseSendableItem,
    type RequestExample,
    type RequestLine,
    type ResponseHeader,
    withHeaderDetails,
} from '@mandor/schema';
import { itemFile, readHashed } from '@mandor/store-fs';
import { schemaOfDraft } from '@mandor/validate';
import { z } from 'zod';

import { savedExample } from './example-change.js';
import { editExamples } from './example-tools.js';
import type { McpContext } from './mcp-context.js';
import type { NodePlace } from './node-place.js';
import { withSchemasLaidOut } from './schema-layout.js';

/** How a send asks for its answer to be kept as an example of the request. */
export const SAVE_ANSWER = z.strictObject({
    name: z.string().min(1).describe('The example; one of that name is written over.'),
    schema: z
        .string()
        .optional()
        .describe(
            'The JSON Schema of the response, as JSON text. Absent keeps the one of the example, or writes the one the body tells.',
        ),
});

type Wanted = z.infer<typeof SAVE_ANSWER>;

/** Headers that carry a session or a credential, told by their name. */
const SESSION_HEADER = /cookie|authorization|authenticat|session|token|csrf|xsrf|api-?key|secret/iu;

/** Headers that say something of this one exchange, not of what the API answers. */
const EXCHANGE_HEADERS = new Set([
    'age',
    'alt-svc',
    'connection',
    'content-encoding',
    'content-length',
    'date',
    'keep-alive',
    'server',
    'transfer-encoding',
    'via',
]);

/** The body as the text an example holds, or why it holds none. */
function textOf(response: HttpResponse): { text: string } | { reason: string } {
    const { body } = response;

    if (body === null) {
        return { text: '' };
    }

    if (body.kind === 'stored') {
        return { reason: 'The body is too large: it went to disk, and an example holds text.' };
    }

    const text = bodyTextOf(response);

    return text === undefined
        ? { reason: 'The body is not text, and an example holds text.' }
        : { text };
}

function keptHeaders(headers: HttpResponse['headers']): ResponseHeader[] | null {
    const kept = headers.filter(([name]) => {
        const lower = name.toLowerCase();

        return !SESSION_HEADER.test(lower) && !EXCHANGE_HEADERS.has(lower);
    });

    return kept.length === 0 ? null : kept.map(([name, value]) => ({ name, value }));
}

function contentTypeOf(headers: HttpResponse['headers']): string {
    const declared = headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? '';

    return (declared.split(';')[0] ?? '').trim().toLowerCase();
}

/** An answer to keep: what came, what was sent to get it and the example asked for. */
type Answer = {
    response: HttpResponse;
    text: string;
    query: readonly RequestLine[];
    wanted: Wanted;
};

/**
 * What the answer writes over the example of its name, `held`: a schema it already has stays, as
 * does what was said of a header, and a new one gets the params it was sent with, pinned, as the
 * app keeps a response.
 */
function sentOf({ response, text, query, wanted }: Answer, held: RequestExample | undefined) {
    const schema =
        wanted.schema ?? held?.schema ?? schemaOfDraft(text, { required: true }) ?? undefined;
    const pinned = query.filter((line) => line.enabled && line.key.trim() !== '');
    const headers = keptHeaders(response.headers);

    return {
        name: wanted.name,
        status: String(response.status),
        contentType: contentTypeOf(response.headers),
        body: text,
        headers: headers === null ? null : withHeaderDetails(headers, held?.headers),
        ...(schema === undefined ? {} : { schema }),
        ...(held === undefined && pinned.length > 0 ? { request: { query: pinned } } : {}),
    };
}

/** The answer kept against its schema, the models it calls read from where the request is. */
async function contractOf(place: NodePlace, schema: string, text: string) {
    const { repo, workspace } = place.found;

    return textContract(schema, text, await calledModels(repo.root, workspace.id, [schema]));
}

/** The request as it was read before it was sent. */
type Read = {
    id: string;
    expectedHash: string;
    query: readonly RequestLine[];
    wanted: Wanted;
    place: NodePlace;
};

/**
 * Writes the example, and answers whether the body kept meets its schema: hiding a secret in it
 * can break a pattern or a length the real answer met.
 */
async function written(
    context: McpContext,
    { id, expectedHash, ...asked }: Read,
    got: HttpResponse,
) {
    const body = textOf(got);

    if ('reason' in body) {
        return { saved: false, reason: body.reason };
    }

    let schema: string | undefined;
    const example = await editExamples(context, {
        id,
        expectedHash,
        change: (examples) => {
            const held = examples[exampleKeys(examples).indexOf(exampleKey(asked.wanted.name))];
            const sent = sentOf({ ...asked, response: got, text: body.text }, held);

            schema = sent.schema;

            return savedExample(examples, sent);
        },
    });

    return {
        saved: true,
        ...example,
        // Part of a body is not judged against the schema of the whole.
        ...(schema === undefined || got.incomplete
            ? {}
            : { contract: await contractOf(asked.place, schema, body.text) }),
    };
}

async function kept(context: McpContext, read: Read, response: HttpResponse | null) {
    if (response === null) {
        return { saved: false, reason: 'No answer came: there is nothing to keep.' };
    }

    try {
        return await written(context, read, response);
    } catch (error) {
        // The request was sent: what could not be written is told beside its answer.
        return { saved: false, reason: error instanceof Error ? error.message : String(error) };
    }
}

/** A request about to be sent, by the id the agent gave and where it is saved. */
type Sending = { id: string; place: NodePlace; wanted: Wanted | undefined };

/**
 * Reads the request before it is sent and answers what keeps its answer: an edit saved while it
 * was being sent is not written over.
 */
export async function answerKeeper(context: McpContext, { id, place, wanted }: Sending) {
    if (wanted === undefined) {
        return () => Promise.resolve({});
    }

    const { repo, workspace } = place.found;
    const file = itemFile(repo.root, workspace.id, place.path);
    const { value, hash } = await readHashed(file, parseCollectionItem);
    const read = {
        id,
        place,
        expectedHash: hash,
        query: parseSendableItem(value).query,
        wanted: withSchemasLaidOut(wanted),
    };

    return async (response: HttpResponse | null) => ({
        savedExample: await kept(context, read, response),
    });
}

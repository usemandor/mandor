import { answerOf, asExample, type RequestExample, type ResponseContent } from '@mandor/schema';
import { createResponses, type NewResponse, readResponseContents } from '@mandor/store-fs';

import { assertRepeatedStatus } from './called-examples.js';
import { assertFreeName, componentPaths } from './component-lookup.js';
import { exampleAt, type ExampleChange, savedExample } from './example-change.js';
import type { ExampleSent } from './example-inputs.js';
import { editExamples } from './example-writes.js';
import type { WrittenItem } from './item-writes.js';
import type { McpContext } from './mcp-context.js';
import { findNode } from './node-place.js';

/** An example asked to call a shared response, by its name, or to stop calling one. */
export type SharedAsk = Omit<ExampleSent, 'shared'> & { shared: string | false };

/** The change, and the shared response it makes of the example when there was none. */
type SharedChange = ExampleChange & { made?: NewResponse };

type Responses = ReadonlyMap<string, ResponseContent>;

function hasFields(sent: Record<string, unknown>): boolean {
    return Object.values(sent).some((value) => value !== undefined);
}

/** A shared example made its own again: the answer it called, under the same name. */
function inlined(
    examples: readonly RequestExample[],
    ask: SharedAsk,
    responses: Responses,
): ExampleChange {
    const sent: ExampleSent = { ...ask, shared: undefined };
    const at = exampleAt(examples, sent.name);
    const ref = examples[at]?.$ref;

    if (ref === undefined) {
        throw new Error(`"${sent.name}" is no shared response of this request.`);
    }

    const content = responses.get(ref);

    if (content === undefined) {
        throw new Error(`There is no shared response named "${ref}" to copy.`);
    }

    return savedExample(examples.toSpliced(at, 1, { ...answerOf(content), name: ref }), sent);
}

/** The shared response an example becomes when none has the name: what the example answers. */
function madeOf(held: RequestExample | undefined, sent: ExampleSent, shared: string): NewResponse {
    if (held === undefined && !hasFields({ ...sent, name: undefined })) {
        throw new Error(`There is no shared response named "${shared}". list_models gives them.`);
    }

    if (held?.$ref !== undefined) {
        throw new Error(`"${held.name}" is shared already: send shared: false first.`);
    }

    const [full] = savedExample(held === undefined ? [] : [held], sent).examples;
    const made: Partial<RequestExample> = { ...full };

    if (made.request !== undefined) {
        throw new Error(
            'A shared response is only the answer, and this example changes what the request sends: send request: null to leave that out.',
        );
    }

    delete made.name;

    return { ...made, name: shared };
}

/** The example of a name calling the shared response, which is made from it when there is none. */
function calling(
    examples: readonly RequestExample[],
    { shared, newName, ...sent }: SharedAsk & { shared: string },
    responses: Responses,
): SharedChange {
    const at = exampleAt(examples, sent.name);

    if (newName !== undefined) {
        throw new Error('A shared response goes by its own name: rename it with save_response.');
    }

    if (examples.some((example, index) => index !== at && example.$ref === shared)) {
        throw new Error(`The request already calls "${shared}".`);
    }

    const held = responses.get(shared);
    const { status, ...said } = { ...sent, name: undefined };

    if (held !== undefined && hasFields(said)) {
        throw new Error(`"${shared}" is there already: change it with save_response.`);
    }

    assertRepeatedStatus(shared, status, held);

    // A call sent back as it is read stays as it is, its response there or gone.
    const isKept = examples[at]?.$ref === shared && !hasFields(said);
    const made = held !== undefined || isKept ? {} : { made: madeOf(examples[at], sent, shared) };
    const entry = asExample({ $ref: shared }) as RequestExample;
    const left =
        at === -1 ? [...examples, entry] : examples.map((each, i) => (i === at ? entry : each));

    return { examples: left, name: shared, ...made };
}

/**
 * Has an example of a request call a shared response, or gives it back its own copy. One made
 * from the example goes in the same commit as the request.
 */
export async function sharedSaved(
    context: McpContext,
    { id, expectedHash, ...ask }: SharedAsk & { id: string; expectedHash: string },
): Promise<WrittenItem & { name: string }> {
    const place = await findNode(context, id);
    const { root } = place.found.repo;
    const workspaceId = place.found.workspace.id;
    const responses = await readResponseContents(root, workspaceId);
    const { shared } = ask;
    const isNew = shared !== false && !responses.has(shared);
    let made: NewResponse | undefined;

    if (isNew) {
        await assertFreeName(root, workspaceId, { kind: 'response', name: '' }, shared);
    }

    return editExamples(context, {
        id,
        expectedHash,
        change: (examples) => {
            const left: SharedChange =
                shared === false
                    ? inlined(examples, ask, responses)
                    : calling(examples, { ...ask, shared }, responses);

            made = left.made;

            return left;
        },
        ...(isNew && {
            beside: {
                paths: componentPaths(root, workspaceId, { kind: 'response', name: shared }),
                write: () => createResponses(root, workspaceId, made === undefined ? [] : [made]),
            },
        }),
    });
}

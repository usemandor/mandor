import {
    asExample,
    exampleKey,
    exampleKeys,
    examplesApart,
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    REQUEST_ITEM_KIND,
    type RequestExample,
    requestExampleSchema,
    type ResponseContent,
    uniqueExampleName,
} from '@mandor/schema';

import { laidOutExample } from './body-layout.js';
import { assertRepeatedStatus } from './called-examples.js';
import { withJsonAsText } from './json-text.js';
import type { ExampleSent } from './example-inputs.js';
import { withoutRemoved } from './removed-fields.js';
import { withSchemasLaidOut } from './schema-layout.js';
import { validated } from './validated.js';

/** The examples of a request as they are left, and the name of the one that was written. */
export type ExampleChange = { examples: RequestExample[]; name: string };

/** The overrides an example of each kind does not have, and what it has instead. */
const FOREIGN_OVERRIDE = new Map([
    [REQUEST_ITEM_KIND, { foreign: ['graphql', 'grpc'], own: 'body' }],
    [GRAPHQL_REQUEST_ITEM_KIND, { foreign: ['body', 'grpc'], own: 'graphql' }],
    [GRPC_REQUEST_ITEM_KIND, { foreign: ['body', 'graphql'], own: 'grpc' }],
]);

/** Whether an item of a kind keeps examples: only a request does. */
export function keepsExamples(kind: string): boolean {
    return FOREIGN_OVERRIDE.has(kind);
}

/** Refuses what an example changes of a request that does not have it. */
export function assertOwnOverride(sent: ExampleSent, kind: string): void {
    const rule = FOREIGN_OVERRIDE.get(kind);

    const refused = rule?.foreign.find((field) => Object.hasOwn(sent.request ?? {}, field));

    if (rule !== undefined && refused !== undefined) {
        throw new Error(
            `An example of a ${kind} request has no ${refused}: it changes ${rule.own}.`,
        );
    }
}

/** A new example, as the app starts one. */
function blank(name: string): RequestExample {
    return { name, status: '200', contentType: 'application/json', body: '' };
}

/** Where the example of a name stands: two names that read the same in the tree are one. */
export function exampleAt(examples: readonly RequestExample[], name: string): number {
    return exampleKeys(examples).indexOf(exampleKey(name));
}

/** Refuses a change to an example that calls a shared response: it says nothing of its own. */
function assertOwnAnswer({ name, $ref }: RequestExample, isChanged: boolean): void {
    if ($ref !== undefined && isChanged) {
        throw new Error(
            `"${name}" is a shared response: change it with save_response, or send shared: false to give this request its own copy.`,
        );
    }
}

/**
 * Writes one example over the ones a request holds, changing only what was sent. A new name is
 * numbered when another example wears it, as the app numbers it.
 */
export function savedExample(
    examples: readonly RequestExample[],
    { name, newName, ...sent }: ExampleSent,
): ExampleChange {
    const found = exampleAt(examples, name);
    const at = found === -1 ? examples.length : found;
    const held = examples[at] ?? blank(name);
    const others = examples.filter((_, index) => index !== at);
    const worn = uniqueExampleName(others, newName ?? held.name);
    const patch = Object.fromEntries(
        Object.entries(sent).filter(([, value]) => value !== undefined),
    );

    assertOwnAnswer(held, newName !== undefined || Object.keys(patch).length > 0);

    const contentType = sent.contentType ?? held.contentType;
    const written = laidOutExample(
        withJsonAsText(
            patch,
            'body',
            /json/iu.test(contentType),
            `The body of a "${contentType}" response is text: send it as a string.`,
        ),
        contentType,
    );
    const example = validated(
        requestExampleSchema,
        withoutRemoved({ ...held, ...written, name: worn }),
        'example',
    );

    return { examples: [...examples.slice(0, at), example, ...examples.slice(at + 1)], name: worn };
}

/** Takes the example of a name out, the others keeping the names their tabs know them by. */
export function deletedExample(examples: readonly RequestExample[], name: string): ExampleChange {
    const at = exampleAt(examples, name);

    if (at === -1) {
        const held = examples.map((example) => `"${example.name}"`).join(', ') || 'none';

        throw new Error(`No example is named "${name}". It has: ${held}.`);
    }

    return { examples: examplesApart(examples).filter((_, index) => index !== at), name };
}

/** The shared responses of the workspace of a request, by name. */
type Responses = ReadonlyMap<string, ResponseContent>;

/** The example that only calls a shared response: it goes by its name and says no more. */
function calledExample(
    { name, shared, status, ...said }: ExampleSent & { shared: string },
    responses: Responses,
): RequestExample {
    if (name !== shared || Object.values(said).some((value) => value !== undefined)) {
        throw new Error(
            `An example that calls a shared response is {"name": "${shared}", "shared": "${shared}"} and nothing else, but the status get_item tells.`,
        );
    }

    assertRepeatedStatus(shared, status, responses.get(shared));

    return asExample({ $ref: shared }) as RequestExample;
}

/**
 * The examples a request is made with, each checked as save_example checks it. Two names that read
 * the same are refused: the second would change the first.
 */
export function newExamples(
    sent: readonly ExampleSent[],
    kind: string,
    responses: Responses,
): RequestExample[] {
    const keys = sent.map(({ name }) => exampleKey(name));
    const twice = sent.find((_, index) => keys.indexOf(keys[index] ?? '') !== index);

    if (twice !== undefined) {
        throw new Error(`It already has an example named "${twice.name}": use another name.`);
    }

    return sent.reduce<RequestExample[]>((examples, example) => {
        const { shared } = example;

        if (typeof shared === 'string') {
            return [...examples, calledExample({ ...example, shared }, responses)];
        }

        assertOwnOverride(example, kind);

        return savedExample(examples, withSchemasLaidOut(example)).examples;
    }, []);
}

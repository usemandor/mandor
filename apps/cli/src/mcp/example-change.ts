import {
    exampleKey,
    exampleKeys,
    examplesApart,
    GRAPHQL_REQUEST_ITEM_KIND,
    REQUEST_ITEM_KIND,
    type RequestExample,
    requestExampleSchema,
    uniqueExampleName,
} from '@mandor/schema';

import { laidOutExample } from './body-layout.js';
import type { ExampleSent } from './example-inputs.js';
import { withoutRemoved } from './removed-fields.js';
import { withSchemasLaidOut } from './schema-layout.js';
import { validated } from './validated.js';

/** The examples of a request as they are left, and the name of the one that was written. */
export type ExampleChange = { examples: RequestExample[]; name: string };

/** The override an example of each kind does not have, and what it has instead. */
const FOREIGN_OVERRIDE = new Map([
    [REQUEST_ITEM_KIND, { foreign: 'graphql', own: 'body' }],
    [GRAPHQL_REQUEST_ITEM_KIND, { foreign: 'body', own: 'graphql' }],
]);

/** What a collection or folder is, where an item says its kind: its examples are responses. */
export const GROUP_OF_RESPONSES = 'folder';

/** Whether an item of a kind keeps examples: only a request does. */
export function keepsExamples(kind: string): boolean {
    return FOREIGN_OVERRIDE.has(kind);
}

/** Refuses what an example changes of a request that does not have it. */
export function assertOwnOverride(sent: ExampleSent, kind: string): void {
    const rule = FOREIGN_OVERRIDE.get(kind);

    if (kind === GROUP_OF_RESPONSES && sent.request !== undefined && sent.request !== null) {
        throw new Error(
            'A response of a collection or folder has no request: it says only what is answered.',
        );
    }

    if (rule !== undefined && Object.hasOwn(sent.request ?? {}, rule.foreign)) {
        throw new Error(
            `An example of a ${kind} request has no ${rule.foreign}: it changes ${rule.own}.`,
        );
    }
}

/** A new example, as the app starts one. */
function blank(name: string): RequestExample {
    return { name, status: '200', contentType: 'application/json', body: '' };
}

/** Where the example of a name stands: two names that read the same in the tree are one. */
function indexOf(examples: readonly RequestExample[], name: string): number {
    return exampleKeys(examples).indexOf(exampleKey(name));
}

/**
 * Writes one example over the ones a request holds, changing only what was sent. A new name is
 * numbered when another example wears it, as the app numbers it.
 */
export function savedExample(
    examples: readonly RequestExample[],
    { name, newName, ...sent }: ExampleSent,
): ExampleChange {
    const found = indexOf(examples, name);
    const at = found === -1 ? examples.length : found;
    const held = examples[at] ?? blank(name);
    const others = examples.filter((_, index) => index !== at);
    const worn = uniqueExampleName(others, newName ?? held.name);
    const patch = Object.fromEntries(
        Object.entries(sent).filter(([, value]) => value !== undefined),
    );
    const written = laidOutExample(patch, sent.contentType ?? held.contentType);
    const example = validated(
        requestExampleSchema,
        withoutRemoved({ ...held, ...written, name: worn }),
        'example',
    );

    return { examples: [...examples.slice(0, at), example, ...examples.slice(at + 1)], name: worn };
}

/** Takes the example of a name out, the others keeping the names their tabs know them by. */
export function deletedExample(examples: readonly RequestExample[], name: string): ExampleChange {
    const at = indexOf(examples, name);

    if (at === -1) {
        const held = examples.map((example) => `"${example.name}"`).join(', ') || 'none';

        throw new Error(`No example is named "${name}". It has: ${held}.`);
    }

    return { examples: examplesApart(examples).filter((_, index) => index !== at), name };
}

/**
 * The examples a request is made with, each checked as save_example checks it. Two names that read
 * the same are refused: the second would change the first.
 */
export function newExamples(sent: readonly ExampleSent[], kind: string): RequestExample[] {
    const keys = sent.map(({ name }) => exampleKey(name));
    const twice = sent.find((_, index) => keys.indexOf(keys[index] ?? '') !== index);

    if (twice !== undefined) {
        throw new Error(
            `The request already has an example named "${twice.name}": use another name.`,
        );
    }

    return sent.reduce<RequestExample[]>((examples, example) => {
        assertOwnOverride(example, kind);

        return savedExample(examples, withSchemasLaidOut(example)).examples;
    }, []);
}

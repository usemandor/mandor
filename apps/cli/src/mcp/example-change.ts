import {
    exampleKey,
    exampleKeys,
    examplesApart,
    type RequestExample,
    requestExampleSchema,
    uniqueExampleName,
} from '@mandor/schema';

import type { ExampleSent } from './example-inputs.js';
import { withoutRemoved } from './removed-fields.js';
import { validated } from './validated.js';

/** The examples of a request as they are left, and the name of the one that was written. */
export type ExampleChange = { examples: RequestExample[]; name: string };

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
    const example = validated(
        requestExampleSchema,
        withoutRemoved({ ...held, ...patch, name: worn }),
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

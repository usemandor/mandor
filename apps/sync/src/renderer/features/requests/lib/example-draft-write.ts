import { examplePartsOf, exampleItemOf } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import { exampleKeys, type RequestExample, type SendableBase } from '@mandor/schema';
import { shellStore } from '@mandor/shell';

import { requestsStore } from '../requests-store.js';
import type { ExampleDraft } from '../examples.slice.js';

import { withSchemaText } from './example-schema.js';
import { sameDraft } from './same-draft.js';
import { writeExampleParts } from './write-example-parts.js';

/** The example a key names in a request, or nothing for a request not read or a key it lost. */
export function exampleAt(
    request: SendableBase | undefined,
    key: string,
): RequestExample | undefined {
    if (request === undefined) {
        return undefined;
    }

    const index = exampleKeys(request.examples).indexOf(key);

    return index === -1 ? undefined : request.examples[index];
}

/**
 * The examples with one in the place of the key's. One the file no longer holds, deleted or
 * renamed elsewhere, goes back at the end: saving it is asking for it to be kept.
 */
function replaced(
    examples: RequestExample[],
    key: string,
    example: RequestExample,
): RequestExample[] {
    const index = exampleKeys(examples).indexOf(key);

    if (index === -1) {
        return [...examples, example];
    }

    return examples.map((each, at) => (at === index ? example : each));
}

/**
 * Keeps what was typed into an example, the schema of its answer included, as its draft. What
 * lands back on what the file holds is no edit at all, and the draft lets go of it: volver no es
 * cambiar.
 */
export function editExample(resource: string, example: RequestExample): void {
    const parts = examplePartsOf(resource);
    const item = exampleItemOf(resource);

    if (parts === null || item === null) {
        return;
    }

    const state = requestsStore.getState();
    const saved = exampleAt(state.requests[item], parts.key);

    if (sameDraft(example, saved)) {
        state.clearExampleDraft(resource);

        return;
    }

    state.setExampleDraft(resource, { example });
}

/** The example as the window has it: its draft, else what its request was read with. */
export function exampleShown(resource: string): RequestExample | undefined {
    const state = requestsStore.getState();
    const item = exampleItemOf(resource);
    const parts = examplePartsOf(resource);

    return (
        state.exampleDrafts[resource]?.example ??
        (item === null || parts === null ? undefined : exampleAt(state.requests[item], parts.key))
    );
}

/**
 * Keeps the text of the schema of the answer of an example, with the example as it stands. An
 * empty text is no schema, and saving it takes the key from the file.
 */
export function editExampleSchema(resource: string, text: string): void {
    const example = exampleShown(resource);

    if (example !== undefined) {
        editExample(resource, withSchemaText(example, text));
    }
}

/** The file holds what was saved: the draft leaves, unless something was typed on it since. */
function settleDraft(resource: string, written: ExampleDraft): void {
    const state = requestsStore.getState();
    const left = state.exampleDrafts[resource];

    if (left === written) {
        state.clearExampleDraft(resource);

        return;
    }

    if (left !== undefined) {
        editExample(resource, left.example);
    }
}

/**
 * Puts the draft of the example on its request's file, and only the example: the request's own
 * draft is not carried along. The draft stays while the write runs, so what is typed meanwhile is
 * kept, and leaves once the file holds it. A refusal keeps it and answers its code, for whoever
 * saved to tell it as a toast. An example with no draft has nothing to save.
 */
export async function saveExample(resource: string): Promise<ErrorCode | null> {
    const draft = requestsStore.getState().exampleDrafts[resource];
    const parts = examplePartsOf(resource);
    const item = exampleItemOf(resource);

    if (draft === undefined || parts === null || item === null) {
        return null;
    }

    const { code, written } = await writeExampleParts(item, (disk) => ({
        examples: replaced(disk.examples, parts.key, draft.example),
    }));

    if (written) {
        settleDraft(resource, draft);
        // One that was deleted is back on its request.
        shellStore.getState().restoreResource(resource);
    }

    return code;
}

import { z } from 'zod';

import type { CollectionItem } from '../collection/collection-item.js';
import { modelNameSchema } from '../named-model/model-name-schema.js';
import type { ResponseContent } from './response-file.js';

function fieldOf(entry: unknown, key: string): unknown {
    return typeof entry === 'object' && entry !== null ? Reflect.get(entry, key) : undefined;
}

/**
 * The name of the shared response an entry of `examples` calls, or nothing for an example that
 * says its own answer.
 */
export function responseRefOf(entry: unknown): string | undefined {
    const ref = fieldOf(entry, '$ref');

    return typeof ref === 'string' ? ref : undefined;
}

/**
 * A reference as a file writes it, `{ $ref: Name }` and no more, read as an example that has its
 * name and no answer yet. One already answered keeps what it was answered with.
 */
export function asExample(entry: unknown): unknown {
    const ref = responseRefOf(entry);

    return ref === undefined || fieldOf(entry, 'status') !== undefined
        ? entry
        : { name: ref, $ref: ref, status: '', contentType: '', body: '' };
}

/** An entry of `examples`, read: an example of its own or the name of a shared response. */
export function exampleEntrySchema<Example extends z.ZodType>(example: Example) {
    return z.preprocess(asExample, example);
}

const REFERENCE = z.object({ $ref: modelNameSchema });

/** The same entry as a file writes it, for the published contract, which rewrites nothing. */
export function writtenEntrySchema<Example extends z.ZodType>(example: Example) {
    return z.union([REFERENCE, example]);
}

function examplesOf(item: Pick<CollectionItem, 'body'>): unknown[] {
    const examples: unknown = item.body['examples'];

    return Array.isArray(examples) ? examples : [];
}

function withExamples<Item extends Pick<CollectionItem, 'body'>>(
    item: Item,
    map: (entry: unknown) => unknown,
): Item {
    const examples = examplesOf(item);

    return examples.length === 0
        ? item
        : { ...item, body: { ...item.body, examples: examples.map(map) } };
}

/** The shared responses an item calls, each once. */
export function namedResponses(item: Pick<CollectionItem, 'body'>): string[] {
    const names = examplesOf(item).map(responseRefOf);

    return [...new Set(names.filter((name) => name !== undefined))];
}

/** What a shared response answers, without the import that wrote it. */
export function answerOf(content: ResponseContent): Omit<ResponseContent, 'origin'> {
    const answer = { ...content };

    delete answer.origin;

    return answer;
}

/**
 * The item with each reference answered by its shared response. It keeps the `$ref`, which tells
 * it was shared; one that names no response is read with its name and no answer.
 */
export function withSharedResponses(
    item: CollectionItem,
    responses: ReadonlyMap<string, ResponseContent>,
): CollectionItem {
    return withExamples(item, (entry) => {
        const ref = responseRefOf(entry);
        const content = ref === undefined ? undefined : responses.get(ref);

        if (ref === undefined || content === undefined) {
            return asExample(entry);
        }

        return { name: ref, ...answerOf(content), $ref: ref };
    });
}

/**
 * The examples that say an answer: one that calls a response nobody has says none, and a document
 * of another tool has nothing to write of it.
 */
export function answeredExamples<Example extends { $ref?: string | undefined; status: string }>(
    examples: readonly Example[],
): Example[] {
    return examples.filter(({ $ref, status }) => $ref === undefined || status !== '');
}

/** The item as its file keeps it: a shared response is its name and no more. */
export function withResponseRefs<Item extends Pick<CollectionItem, 'body'>>(item: Item): Item {
    return withExamples(item, (entry) => {
        const ref = responseRefOf(entry);

        return ref === undefined ? entry : { $ref: ref };
    });
}

import { asRecord, type WorkspaceData, type WorkspaceFolderNode } from '@mandor/interop-core';
import { type ContractDifferences, exampleMismatch } from '@mandor/runner';
import {
    type CollectionItem,
    effectiveItemKind,
    effectiveItemMark,
    GRAPHQL_REQUEST_ITEM_KIND,
} from '@mandor/schema';
import { loadSchemaChecker, type NamedSchemas } from '@mandor/validate';

import { markedName } from '../address/marked-name.js';

/** A value a workspace writes beside its schema: who writes it, by names, and where in it. */
export type WrittenExample = {
    item: string;
    at: string;
    schema: string;
    body: string;
    /** What the example of a response declares it is; a body or a payload is JSON by its kind. */
    contentType?: unknown;
    headers?: unknown;
};

/** One that does not meet its schema, with each field and why. */
export type BrokenExample = { item: string; at: string } & ContractDifferences;

type Pair = {
    at: string;
    schema: unknown;
    body: unknown;
    contentType?: unknown;
    headers?: unknown;
};

/** The shape and the payload of a message of JSON; a request of GraphQL keeps an id there. */
function payloadOf({ kind, body }: CollectionItem): Pair[] {
    const type = body['payloadType'] ?? 'json';

    if (type !== 'json' || effectiveItemKind(kind, body) === GRAPHQL_REQUEST_ITEM_KIND) {
        return [];
    }

    return [{ at: '/payload', schema: body['schema'], body: body['payload'] }];
}

function examplesOf({ body }: CollectionItem): Record<string, unknown>[] {
    const examples = body['examples'];

    return (Array.isArray(examples) ? examples : []).map(asRecord);
}

/** A request whose every documented answer is a 4xx is there to send what gets refused. */
function sentToBeRefused(item: CollectionItem): boolean {
    const examples = examplesOf(item);

    return (
        examples.length > 0 &&
        examples.every(({ status }) => /^4(?:\d\d|XX)$/iu.test(String(status)))
    );
}

/** What a request sends, when it is JSON and meant to be taken. */
function sentOf(item: CollectionItem): Pair[] {
    const { body } = item;
    const sent = asRecord(body['body']);

    if (sent['type'] !== 'json' || sentToBeRefused(item)) {
        return [];
    }

    return [{ at: '/body', schema: body['bodySchema'], body: sent['content'] }];
}

/** The examples a request keeps. */
function answersOf(item: CollectionItem): Pair[] {
    return examplesOf(item).map((example) => ({
        at: `/examples/${String(example['name'])}`,
        schema: example['schema'],
        body: example['body'],
        contentType: example['contentType'],
        headers: example['headers'],
    }));
}

/** Each pair with a text on both sides, under whoever writes it. */
function writtenBy(item: string, pairs: readonly Pair[]): WrittenExample[] {
    return pairs.flatMap(({ schema, body, ...pair }) =>
        typeof schema === 'string' && typeof body === 'string'
            ? [{ ...pair, item, schema, body }]
            : [],
    );
}

function inLevel(level: WorkspaceFolderNode, above: string): WrittenExample[] {
    const path = above === '' ? level.name : `${above}/${level.name}`;

    return [
        ...level.items.flatMap((item) =>
            writtenBy(`${path}/${markedName(item.name, effectiveItemMark(item))}`, [
                ...sentOf(item),
                ...payloadOf(item),
                ...answersOf(item),
            ]),
        ),
        ...level.folders.flatMap((folder) => inLevel(folder, path)),
    ];
}

/** Every value of a workspace written beside its schema: examples, bodies and payloads. */
export function writtenExamples({ collections }: WorkspaceData): WrittenExample[] {
    return collections.flatMap((collection) => inLevel(collection, ''));
}

/** Those that do not meet their schema, by the rule a write tells `exampleMismatches` with. */
export async function brokenExamples(
    written: readonly WrittenExample[],
    models: NamedSchemas,
): Promise<BrokenExample[]> {
    const found: BrokenExample[] = [];

    await loadSchemaChecker();

    // One at a time: thousands of them share the compiled schemas, and nothing waits on disk.
    for (const { item, at, ...texts } of written) {
        const differs = await exampleMismatch(texts, models);

        if (differs !== undefined) {
            found.push({ item, at, ...differs });
        }
    }

    return found;
}

import { asRecord, isRecord, pointerOf, recordAt } from '@mandor/interop-core';
import { scanTemplate } from '@mandor/schema';

import { NAMES_PER_REASON } from './export-report.js';

/** The variables a written document shows in its examples, and what shows them. */
export type ShownVariables = { names: string[]; where: string[]; more?: number };

type Document = Record<string, unknown>;

/** An operation or a message of a document, by the name a reader finds it with. */
type Place = readonly [where: string, node: unknown];

/** The document a place is read from, and the references of it already followed. */
type Walk = { root: Document; followed: Set<string> };

/** The keys of a path that are no method: what they hold is of every operation of it. */
const OF_THE_PATH: ReadonlySet<string> = new Set(['parameters']);

/** Each operation by its method and path; what a path says for all of them, by the path. */
function operationsOf(document: Document): Place[] {
    return Object.entries(recordAt(document, 'paths')).flatMap(([path, item]) =>
        Object.entries(asRecord(item)).map(([key, node]): Place => [
            OF_THE_PATH.has(key) ? path : `${key.toUpperCase()} ${path}`,
            node,
        ]),
    );
}

/** Each message by its channel and name; the parameters of an address, by the channel. */
function messagesOf(document: Document): Place[] {
    return Object.entries(recordAt(document, 'channels')).flatMap(([channel, held]) => {
        const messages = Object.entries(recordAt(asRecord(held), 'messages'));

        return [
            [channel, recordAt(asRecord(held), 'parameters')],
            ...messages.map(([name, message]): Place => [`${channel}/${name}`, message]),
        ];
    });
}

/** Where the documents no reader of which fills a `{{name}}` show their examples. */
const PLACES: ReadonlyMap<string, (document: Document) => Place[]> = new Map([
    ['openapi', operationsOf],
    ['asyncapi', messagesOf],
]);

/** A sample of a message says its payload and headers; a sample of a schema is the value itself. */
function sampleOf(sample: unknown): unknown[] {
    return isRecord(sample) && ('payload' in sample || 'headers' in sample)
        ? [sample['payload'], sample['headers']]
        : [sample];
}

/** A list of samples, or the examples of OpenAPI, each under its name. */
function samplesOf(held: unknown): unknown[] {
    return Array.isArray(held)
        ? held.flatMap(sampleOf)
        : Object.values(asRecord(held)).map((example) => asRecord(example)['value']);
}

/** The keywords that show a value, and what each shows. */
const SHOWING: ReadonlyMap<string, (held: unknown) => unknown[]> = new Map([
    ['example', (held: unknown) => [held]],
    ['examples', samplesOf],
]);

/** The keywords whose keys are names a person gave, such as a property called `example`. */
const KEYED_BY_NAME: ReadonlySet<string> = new Set(['properties', 'patternProperties']);

/** What a `$ref` points at, once: a shared response is shown wherever it is called. */
function pointed(reference: unknown, { root, followed }: Walk): unknown {
    if (typeof reference !== 'string' || followed.has(reference)) {
        return undefined;
    }

    followed.add(reference);

    return pointerOf(reference)?.reduce<unknown>((node, step) => asRecord(node)[step], root);
}

/** Every value shown as an example under a node, what it calls by reference included. */
function shownUnder(node: unknown, walk: Walk): unknown[] {
    if (Array.isArray(node)) {
        return node.flatMap((each) => shownUnder(each, walk));
    }

    return Object.entries(asRecord(node)).flatMap(([key, held]) => {
        if (key === '$ref') {
            return shownUnder(pointed(held, walk), walk);
        }

        if (KEYED_BY_NAME.has(key)) {
            return shownUnder(Object.values(asRecord(held)), walk);
        }

        return SHOWING.get(key)?.(held) ?? shownUnder(held, walk);
    });
}

/** The variables written anywhere in a value, in its keys too. */
function namesIn(value: unknown): string[] {
    if (typeof value === 'string') {
        return scanTemplate(value).flatMap((segment) => ('name' in segment ? [segment.name] : []));
    }

    if (Array.isArray(value)) {
        return value.flatMap(namesIn);
    }

    return Object.entries(asRecord(value)).flat().flatMap(namesIn);
}

/**
 * The variables the examples of an OpenAPI or AsyncAPI document still show as `{{name}}`, read
 * off what was written: a field its schema gave an example shows that one instead, and the
 * variables of a server are declared, not examples. Nothing to say of any other format.
 */
export function variablesInExamples(
    format: string,
    documents: readonly unknown[],
): ShownVariables | undefined {
    const placesOf = PLACES.get(format);
    const found = documents.flatMap((document) => {
        const root = asRecord(document);

        return (placesOf?.(root) ?? []).flatMap(([where, node]) => {
            const names = shownUnder(node, { root, followed: new Set() }).flatMap(namesIn);

            return names.length === 0 ? [] : [{ where, names }];
        });
    });

    if (found.length === 0) {
        return undefined;
    }

    const where = found.slice(0, NAMES_PER_REASON).map((each) => each.where);
    const more = found.length - where.length;
    const names = [...new Set(found.flatMap((each) => each.names))];

    return more > 0 ? { names, where, more } : { names, where };
}

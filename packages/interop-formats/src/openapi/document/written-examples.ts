import { asRecord, isRecord, mapSubschemas, targetOf } from '@mandor/interop-core';

/** What a schema calls an example of the components by; nothing else of the document does. */
const EXAMPLES = '#/components/examples/';

/** A reference that says nothing: its key or its item is left out of the schema. */
const GONE = Symbol('gone');

type Write = (value: unknown) => unknown;

/** Data with each reference to an example written as the value of that example. */
function writerOf(document: Record<string, unknown>): Write {
    const written = new Map<string, unknown>();
    const reading = new Set<string>();

    function followed(reference: string): unknown {
        if (written.has(reference)) {
            return written.get(reference);
        }

        if (reading.has(reference)) {
            return GONE;
        }

        reading.add(reference);
        const found = write(valueNamed(document, reference));

        reading.delete(reference);
        written.set(reference, found);

        return found;
    }

    function write(value: unknown): unknown {
        if (Array.isArray(value)) {
            return value.map(write).filter((each) => each !== GONE);
        }

        if (!isRecord(value)) {
            return value;
        }

        const reference = value['$ref'];

        if (typeof reference === 'string' && reference.startsWith(EXAMPLES)) {
            return followed(reference);
        }

        const entries = Object.entries(value).map(([key, each]) => [key, write(each)] as const);

        return Object.fromEntries(entries.filter(([, each]) => each !== GONE));
    }

    return write;
}

/** What an example holds; an example of the components may only name another one. */
function valueNamed(document: Record<string, unknown>, reference: string): unknown {
    // A reference that leads nowhere reads as an example with nothing in it.
    const example = targetOf(reference, document);

    if (Object.hasOwn(example, 'value')) {
        return example['value'];
    }

    return typeof example['$ref'] === 'string' ? example : GONE;
}

function inSchema(schema: unknown, write: Write): unknown {
    if (!isRecord(schema)) {
        return schema;
    }

    const walked = mapSubschemas(schema, (child) => inSchema(child, write));
    const entries = Object.entries(walked).map(([key, value]) => {
        const told = key === 'example' || key === 'examples';

        return [key, told ? write(value) : value] as const;
    });

    return Object.fromEntries(entries.filter(([, value]) => value !== GONE));
}

function eachSchema(named: unknown, write: Write): unknown {
    return Object.fromEntries(
        Object.entries(asRecord(named)).map(([name, schema]) => [name, inSchema(schema, write)]),
    );
}

/** How the value of each key that holds schemas is read; any other one is walked on. */
const HOLDING = new Map<string, (value: unknown, write: Write) => unknown>([
    ['schema', inSchema],
    ['schemas', eachSchema],
]);

/** Everywhere a document holds a schema: under `schema`, and each of its components. */
function inDocument(node: unknown, write: Write): unknown {
    if (Array.isArray(node)) {
        return node.map((each) => inDocument(each, write));
    }

    if (!isRecord(node)) {
        return node;
    }

    return Object.fromEntries(
        Object.entries(node).map(([key, value]) => [
            key,
            (HOLDING.get(key) ?? inDocument)(value, write),
        ]),
    );
}

/**
 * A document whose schemas say their examples themselves: a `$ref` to an example of the
 * components, in `example` or `examples` at any depth, is replaced by what that example holds.
 * One that reaches nothing is left out, so it refuses nothing of the document.
 */
export function withExamplesWritten(document: Record<string, unknown>): Record<string, unknown> {
    return asRecord(inDocument(document, writerOf(document)));
}

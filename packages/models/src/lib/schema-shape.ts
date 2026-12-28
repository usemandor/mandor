/** A node of a schema that says something by keyword. */
export type SchemaNode = Readonly<Record<string, unknown>>;

export function isSchemaNode(value: unknown): value is SchemaNode {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** What a `$ref` calls: the schema of a model by its name, or a part of the root by a pointer. */
export type SchemaBook = {
    named: (name: string) => unknown;
    root: unknown;
};

function pointed(root: unknown, pointer: string): unknown {
    const steps = pointer.split('/').slice(1);

    return steps.reduce<unknown>((value, step) => {
        const key = step.replaceAll('~1', '/').replaceAll('~0', '~');

        return isSchemaNode(value) ? value[key] : undefined;
    }, root);
}

/** A node once every `$ref` and list around it is followed. */
export type ReachedShape = {
    target: unknown;
    /** The model called by name, when the node is one. */
    model: string | undefined;
    /** The last step of a `$ref` within the root. */
    local: string | undefined;
    list: boolean;
};

function refShape(reference: string, book: SchemaBook): ReachedShape {
    if (reference.startsWith('#')) {
        const local = reference.slice(reference.lastIndexOf('/') + 1);

        return { target: pointed(book.root, reference), model: undefined, local, list: false };
    }

    return { target: book.named(reference), model: reference, local: undefined, list: false };
}

/** Follows a `$ref` and the items of a list, one of each: a list of lists reads as a list. */
export function reachedShape(node: unknown, book: SchemaBook): ReachedShape {
    const plain = { target: node, model: undefined, local: undefined, list: false };

    if (!isSchemaNode(node)) {
        return plain;
    }

    if (typeof node['$ref'] === 'string') {
        return refShape(node['$ref'], book);
    }

    const items = node['items'];

    if (!isSchemaNode(items)) {
        return plain;
    }

    const inner = typeof items['$ref'] === 'string' ? refShape(items['$ref'], book) : undefined;

    return { ...(inner ?? { ...plain, target: items }), list: true };
}

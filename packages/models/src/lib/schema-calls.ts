import type { ModelDocument, SchemaReader } from './schema-reader.js';
import { isSchemaNode } from './schema-shape.js';

/** A node and the document that writes it, which its pointers are read against. */
export type WrittenNode = {
    node: unknown;
    /** The model whose document it is. */
    model: string;
    document: ModelDocument;
};

export type SchemaBook = {
    named: SchemaReader;
    /** Whether every model has been read, so that a name `named` lacks is of none. */
    complete: boolean;
};

/** Where a `$ref` leads. */
export type Call = {
    /** Tells it apart from every part of every model. */
    key: string;
    /** The model called by its name, or the last step of a pointer. */
    name: string;
    byName: boolean;
    /** Nothing when it calls a model that is not among those read. */
    to: WrittenNode | undefined;
};

function pointed(root: unknown, pointer: string): unknown {
    const steps = pointer.split('/').slice(1);

    return steps.reduce<unknown>((value, step) => {
        const key = step.replaceAll('~1', '/').replaceAll('~0', '~');

        return isSchemaNode(value) ? value[key] : undefined;
    }, root);
}

function pointerCall(reference: string, written: WrittenNode): Call {
    const to = { ...written, node: pointed(written.document.root, reference) };
    // Without its `#` a pointer to the whole document is told as its model: a name has no `/`.
    const key = `${written.model}${reference.slice(1)}`;

    return { key, name: reference.slice(reference.lastIndexOf('/') + 1), byName: false, to };
}

function nameCall(name: string, book: SchemaBook): Call {
    const document = book.named(name);
    const to = document && { node: document.root, model: name, document };

    return { key: name, name, byName: true, to };
}

/** What the `$ref` of a node leads to; nothing when it has none, or one that is an address. */
export function called(written: WrittenNode, book: SchemaBook): Call | undefined {
    const reference = isSchemaNode(written.node) ? written.node['$ref'] : undefined;

    if (typeof reference !== 'string') {
        return undefined;
    }

    if (reference.startsWith('#')) {
        return pointerCall(reference, written);
    }

    return written.document.calls.has(reference) ? nameCall(reference, book) : undefined;
}

/** A call and those it goes on to: a model that is another one is that one too. */
export function callChain(written: WrittenNode, book: SchemaBook): Call[] {
    const chain: Call[] = [];
    const seen = new Set<string>();
    let call = called(written, book);

    while (call !== undefined && !seen.has(call.key)) {
        chain.push(call);
        seen.add(call.key);
        call = call.to && called(call.to, book);
    }

    return chain;
}

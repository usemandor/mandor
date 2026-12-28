import { namedRefsIn } from '@mandor/validate';

import { schemaValue } from './schema-value.js';

/** A document as it reads, with the names by which it calls models. */
export type ModelDocument = { root: unknown; calls: ReadonlySet<string> };

export type SchemaReader = (name: string) => ModelDocument | undefined;

/** A text as a document, or nothing when it cannot be read. */
export function modelDocumentOf(text: string): ModelDocument | null {
    const read = schemaValue(text);

    if (read === null) {
        return null;
    }

    return { root: read.value, calls: new Set(namedRefsIn(text)) };
}

/**
 * The documents of the models, each one read once however many fields call it. One that cannot be
 * read says nothing: only a name that is of no model gives no document.
 */
export function schemaReader(schemas: ReadonlyMap<string, string>): SchemaReader {
    const read = new Map<string, ModelDocument>();

    return (name) => {
        const text = schemas.get(name);

        if (text === undefined) {
            return undefined;
        }

        const document = read.get(name) ??
            modelDocumentOf(text) ?? { root: {}, calls: new Set<string>() };

        read.set(name, document);

        return document;
    };
}

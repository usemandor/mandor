import { type Described, isRecord } from '@mandor/interop-core';

import { declaredSchema, namedSchemaText } from './named-schemas.js';

/** What a request or a response says as the document wrote it, its references not followed. */
export type Written = {
    /** The schema of a media type as the text that keeps the names it takes from the components. */
    named: (contentType: string) => string | undefined;
    schema: (contentType: string) => Record<string, unknown> | undefined;
    /** Where the references of that schema lead. */
    root?: Record<string, unknown>;
};

/** Nothing kept of the writing: the followed document is all there is. */
export const AS_FOLLOWED: Written = { named: () => undefined, schema: () => undefined };

/** The schema of a media type as written, with where its references lead; none when not kept. */
export function describedBy(written: Written, contentType: string): Described | undefined {
    const schema = written.schema(contentType);

    return schema === undefined || written.root === undefined
        ? undefined
        : { schema, root: written.root };
}

export function asWritten(holder: unknown, declared: Record<string, unknown>): Written {
    return {
        named: (contentType) => namedSchemaText(holder, contentType, declared),
        schema: (contentType) => {
            const schema = declaredSchema(holder, contentType, declared);

            return isRecord(schema) ? schema : undefined;
        },
        root: declared,
    };
}

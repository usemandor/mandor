import {
    asRecord,
    type ComponentModels,
    type Described,
    isRecord,
    recordAt,
} from '@mandor/interop-core';

import { followed } from '../document/followed.js';

/** What a request or a response says as the document wrote it, its references not followed. */
export type Written = {
    /** The schema of a media type as the text that calls the components it takes by name. */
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

/** The schema of a media type of a request or a response as the document wrote it. */
function declaredSchema(
    holder: unknown,
    contentType: string,
    declared: Record<string, unknown>,
): unknown {
    const media = recordAt(recordAt(followed(asRecord(holder), declared), 'content'), contentType);

    return media['schema'];
}

export function asWritten(
    holder: unknown,
    declared: Record<string, unknown>,
    calling: ComponentModels['calling'],
): Written {
    return {
        named: (contentType) => calling(declaredSchema(holder, contentType, declared)),
        schema: (contentType) => {
            const schema = declaredSchema(holder, contentType, declared);

            return isRecord(schema) ? schema : undefined;
        },
        root: declared,
    };
}

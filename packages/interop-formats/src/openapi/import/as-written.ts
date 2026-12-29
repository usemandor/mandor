import {
    asRecord,
    type ComponentModels,
    type Described,
    isRecord,
    recordAt,
    textAt,
} from '@mandor/interop-core';
import { isResponseName } from '@mandor/schema';

import { followed } from '../document/followed.js';
import { RESPONSE_COMPONENTS } from '../export/document-responses.js';
import { SET_COOKIE } from '../export/response-headers.js';

/** What a request or a response says as the document wrote it, its references not followed. */
export type Written = {
    /** The schema of a media type as the text that calls the components it takes by name. */
    named: (contentType: string) => string | undefined;
    schema: (contentType: string) => Record<string, unknown> | undefined;
    /** The schema of a header of a response, as the text that calls the components it takes. */
    header: (name: string) => string | undefined;
    /** Where the references of that schema lead. */
    root?: Record<string, unknown>;
    /** The response of the components that was called, by its name. */
    component?: string | undefined;
};

/** Nothing kept of the writing: the followed document is all there is. */
export const AS_FOLLOWED: Written = {
    named: () => undefined,
    schema: () => undefined,
    header: () => undefined,
};

/** The schema of one line of a header: a header told line by line declares them as a list. */
export function lineSchema(name: string, schema: unknown): Record<string, unknown> {
    const declared = asRecord(schema);

    return name.toLowerCase() === SET_COOKIE && declared['type'] === 'array'
        ? recordAt(declared, 'items')
        : declared;
}

/** The schema of a media type as written, with where its references lead; none when not kept. */
export function describedBy(written: Written, contentType: string): Described | undefined {
    const schema = written.schema(contentType);

    return schema === undefined || written.root === undefined
        ? undefined
        : { schema, root: written.root };
}

/** The name of the shared response a `$ref` to the components calls, when a file can have it. */
function componentNameOf(holder: unknown): string | undefined {
    const ref = textAt(asRecord(holder), '$ref');
    const name = ref?.startsWith(RESPONSE_COMPONENTS)
        ? ref.slice(RESPONSE_COMPONENTS.length)
        : undefined;

    return name !== undefined && isResponseName(name) ? name : undefined;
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
        component: componentNameOf(holder),
        named: (contentType) => calling(declaredSchema(holder, contentType, declared)),
        schema: (contentType) => {
            const schema = declaredSchema(holder, contentType, declared);

            return isRecord(schema) ? schema : undefined;
        },
        header: (name) => {
            const headers = recordAt(followed(asRecord(holder), declared), 'headers');
            const written = followed(asRecord(headers[name]), declared);

            return calling(lineSchema(name, written['schema']));
        },
        root: declared,
    };
}

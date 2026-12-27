import { bodyContentType, type SendableBody, scanTemplate } from '@mandor/schema';

import type { Parts } from './unkept-rows.js';

/** The body kinds a document names by whatever `Content-Type` its request writes. */
const TYPED_BY_HEADER = new Set(['json', 'text', 'xml', 'binary', 'graphql']);

/** The headers a document may say without a parameter, each with whether this one is said. */
const SAID: Readonly<Record<string, (line: Line, bodyType: string) => boolean>> = {
    accept: () => false,
    authorization: () => false,
    'content-type': isSaidByBody,
};

type Line = Parts['headers'][number];

/**
 * Whether a header of the request leaves a document nowhere: `Accept` and `Authorization` are
 * never parameters, and a `Content-Type` is said only as the type of the body.
 */
export function holdsUnsaidHeader({ headers, body }: Parts): boolean {
    return headers.some((line) => SAID[line.key.toLowerCase()]?.(line, body.type) === false);
}

function isSaidByBody({ value, enabled }: Line, bodyType: string): boolean {
    const written = value.trim();
    const waits = scanTemplate(written).some(({ kind }) => kind === 'variable');

    if (!enabled || written === '' || waits) {
        return false;
    }

    return (
        TYPED_BY_HEADER.has(bodyType) ||
        written === bodyContentType({ type: bodyType as SendableBody['type'] })
    );
}

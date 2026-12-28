import { sample } from 'openapi-sampler';

import { type Described, shortSchema } from '@mandor/interop-core';

/** What a sample leaves out: what only the other side writes. */
export const SENT = { skipReadOnly: true };
export const ANSWERED = { skipWriteOnly: true };

/**
 * A value made from a schema of the document: from the followed one, or from the written one
 * cut short where its models make the value long. A schema that points outside the document cannot be
 * followed, and has no sample to give.
 */
export function sampleOf(
    followed: Described,
    written: Described | undefined,
    side: typeof SENT | typeof ANSWERED,
): unknown {
    const { schema, root } =
        (written === undefined ? undefined : shortSchema(written.schema, written.root)) ?? followed;

    try {
        return sample(schema, { quiet: true, ...side }, root);
    } catch {
        return undefined;
    }
}

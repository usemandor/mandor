import { MAX_SCHEMA_BYTES } from '@mandor/graphql';
import { callsModel } from '@mandor/runner';
import { readModelSchemas, workspaceDataOf } from '@mandor/store-fs';
import type { NamedSchemas } from '@mandor/validate';

import {
    type BrokenExample,
    brokenExamples,
    writtenExamples,
} from '../validate/written-examples.js';

type Change = { root: string; workspaceId: string; from: string; to: string };

function placeOf({ item, at }: BrokenExample): string {
    return JSON.stringify([item, at]);
}

/**
 * The examples a new schema of a model breaks: they call it, and they met it with the models as
 * they were `before`.
 */
export async function brokenByModel(
    { root, workspaceId, from, to }: Change,
    before: NamedSchemas,
): Promise<BrokenExample[]> {
    const data = await workspaceDataOf(root, workspaceId, { schemaBytes: MAX_SCHEMA_BYTES });
    const after = await readModelSchemas(root, workspaceId);
    const calling = writtenExamples(data).filter(({ schema }) => callsModel(schema, to, after));
    // Under its new name too: the schemas that call it were written over with that one.
    const asBefore = new Map(before).set(to, before.get(from) ?? '');
    const broken = await brokenExamples(calling, after);
    const already = new Set((await brokenExamples(calling, asBefore)).map(placeOf));

    return broken.filter((each) => !already.has(placeOf(each)));
}

import {
    type SchemaWarnings,
    type WrittenWarnings,
    writtenNames,
    writtenWarnings,
} from '@mandor/runner';
import { readModelSchemas, readResponseContents } from '@mandor/store-fs';

import { similarName } from '../named-model/similar-name.js';

type Place = { root: string; workspaceId: string };

type Missing = { name: string; similar?: string };

async function likened<T extends Missing>(
    missing: readonly T[] | undefined,
    names: () => Promise<ReadonlyMap<string, unknown>>,
): Promise<T[] | undefined> {
    if (missing === undefined) {
        return undefined;
    }

    const there = [...(await names()).keys()];

    return missing.map((each) => ({ ...each, ...similarName(each.name, there) }));
}

/**
 * The warnings of a write, each model or shared response that is not there with the one its name
 * resembles.
 */
export async function withSimilarNames<T extends SchemaWarnings | WrittenWarnings>(
    warnings: T,
    { root, workspaceId }: Place,
): Promise<T> {
    const { missingModels, missingResponses }: WrittenWarnings = warnings;
    const models = await likened(missingModels, () => readModelSchemas(root, workspaceId));
    const responses = await likened(missingResponses, () =>
        readResponseContents(root, workspaceId),
    );

    return {
        ...warnings,
        ...(models && { missingModels: models }),
        ...(responses && { missingResponses: responses }),
    };
}

/** What a write has to say of what it left: the names nothing defines and what is wrong. */
export async function toldOf(written: Parameters<typeof writtenNames>[0]) {
    const names = await writtenNames(written);
    const warnings = await writtenWarnings(written.item, written);

    return { ...names, ...(await withSimilarNames(warnings, written)) };
}

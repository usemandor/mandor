import { basename } from 'node:path';

import type { LocalFile } from '@mandor/schema';
import { localFileSource, type GrantPlace } from '@mandor/store-fs';

import type { ResolvedRequest } from '../request/resolved-request.js';
import type { ChosenNames } from './snippet-request-of.js';

function hasFile(holder: object): holder is { local: LocalFile } {
    return 'local' in holder && holder.local !== undefined;
}

/** The ids of the files of the body about to be written as code: its own, or its fields'. */
function fileIdsOf({ body }: ResolvedRequest): string[] {
    const holders: object[] = [body, ...('fields' in body ? body.fields : [])];

    return holders.flatMap((holder) => (hasFile(holder) ? [holder.local.id] : []));
}

export async function chosenNamesOf(
    root: string,
    place: GrantPlace,
    resolved: ResolvedRequest,
): Promise<ChosenNames> {
    const found = await Promise.all(
        fileIdsOf(resolved).map(async (id) => {
            const source = await localFileSource(root, place, id);

            return source === null ? [] : [[id, basename(source)] as const];
        }),
    );

    return new Map(found.flat());
}

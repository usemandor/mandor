import type { Scalar } from 'yaml';

import { inGroups } from '../disk/in-groups.js';
import { referringFile, type Referring, yamlFilesOf } from '../named-model/calling-files.js';
import { responseCallsIn } from './response-calls.js';

/** A request that calls a shared response, with the `$ref` of each example that does. */
export type CallingRequest = Referring & { path: string; calls: Scalar[] };

async function callingRequest(root: string, path: string, name: string): Promise<CallingRequest[]> {
    const read = await referringFile(root, path);
    const calls = read === undefined ? [] : responseCallsIn(read.document, name);

    return read === undefined || calls.length === 0 ? [] : [{ ...read, path, calls }];
}

/** Every request of a workspace that calls that shared response, by its path from the repo. */
export async function callingRequests(
    root: string,
    workspaceId: string,
    name: string,
): Promise<CallingRequest[]> {
    const files = await yamlFilesOf(root, workspaceId, ['collections']);
    const found = await inGroups(files, (path) => callingRequest(root, path, name));

    return found.flat();
}

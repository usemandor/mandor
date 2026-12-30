import { itemFileMark } from '@mandor/schema';

import type { ModelUse } from '../named-model/model-uses.js';
import { entityOfPath } from '../repo/entity-of-path.js';
import { nameInText } from '../repo/name-in-text.js';
import { type CallingRequest, callingRequests } from './calling-requests.js';

function useOf({ path, text, document, calls }: CallingRequest): ModelUse[] {
    const entity = entityOfPath(path);

    if (entity === null) {
        return [];
    }

    const mark = itemFileMark(document.toJS());
    const use = { entity, name: nameInText(path, text), ...(mark !== undefined && { mark }) };

    return [{ ...use, at: calls.map(({ value }) => `examples/${String(value)}`), rewritten: true }];
}

/** Where a shared response, or any of several, is used: every request that names it. */
export async function responseUses(
    root: string,
    workspaceId: string,
    name: string | readonly string[],
): Promise<ModelUse[]> {
    const calling = await callingRequests(root, workspaceId, name);

    return calling.flatMap(useOf);
}

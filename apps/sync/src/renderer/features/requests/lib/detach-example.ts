import { exampleItemOf, examplePartsOf, loadCollection } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import { settleResponse } from '@mandor/models';
import { exampleKeys, examplesApart, uniqueExampleName, type RequestExample } from '@mandor/schema';

import { drawRow } from './draw-examples.js';
import { ownExample } from './settle-shared.js';
import { writeExampleParts } from './write-example-parts.js';

function ownAt(examples: RequestExample[], key: string): RequestExample[] | null {
    const index = exampleKeys(examples).indexOf(key);
    const shared = examples[index];

    if (shared === undefined) {
        return null;
    }

    const others = examples.filter((_, at) => at !== index);
    const own = { ...ownExample(shared), name: uniqueExampleName(others, shared.name) };

    return examplesApart(examples).map((each, at) => (at === index ? own : each));
}

/** Gives a shared example an answer of its own, as the response says it now. */
export async function detachExample(resource: string, name: string): Promise<ErrorCode | null> {
    const parts = examplePartsOf(resource);
    const item = exampleItemOf(resource);

    if (parts === null || item === null) {
        return null;
    }

    drawRow(item, parts.key, { shared: undefined });

    // What is still being typed in the tab of the response is part of what it answers.
    await settleResponse(parts.workspaceId, name);

    const { code, written } = await writeExampleParts(item, (disk) => {
        const examples = ownAt(disk.examples, parts.key);

        return examples === null ? null : { examples };
    });

    // Disk says again what the row drew ahead of it.
    if (!written) {
        await loadCollection(parts.workspaceId);
    }

    return code;
}

import { collectionStore, exampleResource, itemPartsOf } from '@mandor/collections';
import { exampleKey, uniqueExampleName, type RequestExample } from '@mandor/schema';
import { originName } from '@mandor/shell';

import { openNewExample } from './open-example.js';
import { writeExampleParts, type ExamplesWritten } from './write-example-parts.js';

/**
 * Writes one more example on a request, under a name no other has, shows it under its request in
 * the tree and opens it kept. A request saved nowhere has no file to hold it.
 */
export async function addExample(
    itemResource: string,
    example: RequestExample,
): Promise<ExamplesWritten> {
    let kept = '';
    const result = await writeExampleParts(itemResource, (disk) => {
        kept = uniqueExampleName(disk.examples, example.name);

        return { examples: [...disk.examples, { ...example, name: kept }] };
    });
    const parts = itemPartsOf(itemResource);

    if (result.written && parts !== null) {
        collectionStore.getState().openExamples(parts.workspaceId, parts.path, true);
        openNewExample(
            exampleResource(originName(), parts.workspaceId, parts.path, exampleKey(kept)),
        );
    }

    return result;
}

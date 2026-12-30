import { exampleResource } from '@mandor/collections';
import type { ExampleUse } from '@mandor/models';
import { exampleKey } from '@mandor/schema';
import { originName, shellStore } from '@mandor/shell';

import { openExample } from './open-example.js';

/** Opens the example a use of a model is written in, kept, and answers its resource. */
export function openUsedExample({
    aside,
    example,
    path,
    section,
    workspaceId,
}: ExampleUse): string {
    const resource = exampleResource(originName(), workspaceId, path, exampleKey(example));

    openExample(resource, { beside: aside, preview: false });

    if (section !== undefined) {
        shellStore.getState().setSection(resource, section);
    }

    return resource;
}

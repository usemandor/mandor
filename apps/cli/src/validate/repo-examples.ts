import { MAX_SCHEMA_BYTES } from '@mandor/graphql';
import { loadRepo, readModelSchemas, workspaceDataOf } from '@mandor/store-fs';

import { brokenExamples, type BrokenExample, writtenExamples } from './written-examples.js';

async function ofWorkspace(root: string, workspaceId: string): Promise<BrokenExample[]> {
    const data = await workspaceDataOf(root, workspaceId, { schemaBytes: MAX_SCHEMA_BYTES });
    const models = await readModelSchemas(root, workspaceId);
    const found = await brokenExamples(writtenExamples(data), models);

    return found.map((each) => ({ ...each, item: `${data.name}/${each.item}` }));
}

/** Every example of a repo that does not meet its schema, a workspace at a time. */
export async function repoExamples(root: string): Promise<BrokenExample[]> {
    const { workspaces } = await loadRepo(root);
    const found: BrokenExample[] = [];

    for (const { id } of workspaces) {
        found.push(...(await ofWorkspace(root, id)));
    }

    return found;
}

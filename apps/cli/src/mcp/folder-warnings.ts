import { writtenWarnings } from '@mandor/runner';
import type { FolderSettings } from '@mandor/schema';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { GROUP_OF_RESPONSES } from './example-change.js';
import { withSimilarModels } from './similar-models.js';

/** What is wrong with the responses just written on a collection or folder; nothing sent, none. */
export async function responseWarnings(
    { repo, workspace }: FoundWorkspace,
    responses: FolderSettings['responses'],
): Promise<object> {
    if (responses === undefined) {
        return {};
    }

    const at = { root: repo.root, workspaceId: workspace.id };
    const warnings = await writtenWarnings({ kind: GROUP_OF_RESPONSES, body: { responses } }, at);

    return withSimilarModels(warnings, at);
}

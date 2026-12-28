import { writtenWarnings } from '@mandor/runner';
import { folderSettingsSchema, type RequestExample } from '@mandor/schema';
import { nodePlaces, writeFolderSettings } from '@mandor/store-fs';

import { assertStillRead } from './as-read.js';
import { type ExampleChange, GROUP_OF_RESPONSES } from './example-change.js';
import { heldSettings } from './folder-settings-tools.js';
import type { WrittenItem } from './item-writes.js';
import type { McpContext } from './mcp-context.js';
import { assertGroup, type NodePlace } from './node-place.js';
import { withSimilarModels } from './similar-models.js';
import { validated } from './validated.js';
import { assertApp } from './workspace-app.js';
import { writtenInRepo } from './written-in-repo.js';

/** An edit of the responses of a collection or folder: the read it was made from, and the change. */
type ResponsesEdit = {
    expectedHash: string;
    change: (examples: readonly RequestExample[], kind: string) => ExampleChange;
};

/**
 * Writes the responses a collection or folder hands down to every request below it, in one commit,
 * and answers the name of the one written with what is wrong with them.
 */
export async function editFolderResponses(
    context: McpContext,
    place: NodePlace,
    { expectedHash, change }: ResponsesEdit,
): Promise<WrittenItem & { name: string }> {
    const { repo, workspace } = place.found;
    let left: ExampleChange = { examples: [], name: '' };

    assertApp(place.found, 'request');

    const written = await writtenInRepo({
        repo,
        ended: context.ended,
        paths: nodePlaces(repo.root, workspace.id, place.path),
        change: ({ name }) => ({ kind: 'update-folder', name }),
        work: async () => {
            await assertGroup(place);

            const before = await heldSettings(place);

            assertStillRead(place.id, { now: before.hash, read: expectedHash });
            left = change(before.settings.responses ?? [], GROUP_OF_RESPONSES);

            const responses = left.examples.length === 0 ? undefined : left.examples;
            const { name } = validated(
                folderSettingsSchema,
                { ...before.settings, responses },
                'folder',
            );

            await writeFolderSettings(repo.root, workspace.id, place.path, { responses });

            return { id: place.id, hash: (await heldSettings(place)).hash, name };
        },
    });
    const at = { root: repo.root, workspaceId: workspace.id };
    const warnings = await writtenWarnings(
        { kind: GROUP_OF_RESPONSES, body: { responses: left.examples } },
        at,
    );

    return { ...written, ...(await withSimilarModels(warnings, at)), name: left.name };
}

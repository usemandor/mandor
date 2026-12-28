import { landStage, openStage, stageImportPlan, stageNewWorkspace } from '@mandor/store-fs';

import { cleared, type ImportAsk, type Imported, plannedWhole, saved } from './import-steps.js';

/**
 * Makes the workspace the import asks for and fills it apart, as the window does, and lands both
 * at once: a write that fails or is cut leaves the repo as it was, with no empty workspace behind.
 * Runs in the turn of the repo.
 */
export async function writeNewWorkspace(ask: ImportAsk): Promise<Imported> {
    const { io, found } = ask;
    const { repo, workspace } = found;
    const { name, plan, held } = await plannedWhole(ask);
    const stage = await openStage(repo.root);

    try {
        const made = await stageNewWorkspace(repo.root, stage, workspace);
        const staged = await stageImportPlan(stage, {
            root: repo.root,
            workspaceId: workspace.id,
            plan,
        });
        const { places, applied, refused } = await staged.settle();

        if (refused !== undefined) {
            throw new Error(
                `Nothing was written: "${refused.route}" could not be (${String(refused.reason)}).`,
            );
        }

        io.signal.throwIfAborted();

        const landing = [...places, ...made];
        const { commit } = await saved(ask, name, landing, () =>
            landStage(repo.root, stage, landing),
        );

        return { name, plan, applied, held, commit };
    } finally {
        await cleared(stage, io);
    }
}

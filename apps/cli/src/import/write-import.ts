import {
    applyImportPlan,
    type HeldSecrets,
    type ImportStage,
    inRepoTurn,
    landStage,
    openStage,
    placesOf,
    stageImportPlan,
    standingCollections,
    type StagedImport,
} from '@mandor/store-fs';

import {
    cleared,
    type ImportAsk,
    type Imported,
    type Planned,
    planned,
    plannedWhole,
    saved,
} from './import-steps.js';
import { assertNothingTypedIsLost } from './typed-loss.js';
import { writeNewWorkspace } from './write-new-workspace.js';

/**
 * Plans, writes and saves in the turn of the repo: a write of the app or of an agent would
 * otherwise land between the plan and the files it was planned from. The commit takes what the
 * plan changes, as the window's does: a file it left alone may hold a value typed into a secret,
 * which no history takes.
 */
async function writtenInTurn(ask: ImportAsk): Promise<Imported> {
    const { repo, workspace } = ask.found;
    const { name, plan, held } = await plannedWhole(ask);
    const places = placesOf(repo.root, workspace.id, plan.entries);
    const { result, commit } = await saved(ask, name, places, () =>
        applyImportPlan(repo.root, workspace.id, plan),
    );

    return { name, plan, applied: result, held, commit };
}

/** The collections of the workspace, to tell whether one came or went. */
async function standing({ found }: ImportAsk): Promise<string> {
    const collections = await standingCollections(found.repo.root, found.workspace.id);

    return collections.map(({ route }) => route).join('/');
}

/** What an import that only adds has put together apart, waiting for the turn of the repo. */
type Ready = {
    stage: ImportStage;
    inside: Planned;
    staged: StagedImport;
    held: HeldSecrets;
    /** The collections it was planned against. */
    before: string;
};

/**
 * Lands what was put together, with what goes beside the collections, which is planned against
 * what stands now. Null when it cannot go in whole.
 */
async function landed(ask: ImportAsk, ready: Ready): Promise<Imported | null> {
    const { io, found } = ask;
    const { repo, workspace } = found;
    const { stage, inside, held } = ready;

    io.signal.throwIfAborted();

    // Another import landed meanwhile: what this one would add may be there already.
    if ((await standing(ask)) !== ready.before) {
        return null;
    }

    const beside = await planned(ask, held, 'beside');
    const plan = { ...inside.plan, entries: [...inside.plan.entries, ...beside.plan.entries] };

    await assertNothingTypedIsLost(found, plan);

    const rest = await stageImportPlan(stage, {
        root: repo.root,
        workspaceId: workspace.id,
        plan: beside.plan,
    });
    const first = await ready.staged.settle();
    const second = first.refused === undefined ? await rest.settle() : first;

    if (second.refused !== undefined) {
        return null;
    }

    const places = [...first.places, ...second.places];
    const { commit } = await saved(ask, inside.name, places, () =>
        landStage(repo.root, stage, places),
    );

    return {
        name: inside.name,
        plan,
        applied: [...first.applied, ...second.applied],
        held,
        commit,
    };
}

/**
 * An import whose collections are all new is put together apart, where no save of the app or of
 * an agent waits for it, and only its landing takes the turn of the repo. Null for one that
 * writes over what stands, that found the collections changed when its turn came, or that
 * could not go in whole: that one goes in the turn, planned again, which answers entry by entry.
 */
async function landedApart(ask: ImportAsk): Promise<Imported | null> {
    const { io, found } = ask;
    const { repo, workspace } = found;
    const held: HeldSecrets = new Map();
    const before = await standing(ask);
    const inside = await planned(ask, held, 'inside');

    if (!inside.plan.entries.every((entry) => entry.class === 'add')) {
        return null;
    }

    const stage = await openStage(repo.root);

    try {
        const staged = await stageImportPlan(stage, {
            root: repo.root,
            workspaceId: workspace.id,
            plan: inside.plan,
        });

        const ready = { stage, inside, staged, held, before };

        return await inRepoTurn(repo.root, () => landed(ask, ready));
    } finally {
        await cleared(stage, io);
    }
}

/** What the import would do, with nothing written. */
async function foreseen(ask: ImportAsk): Promise<Imported> {
    const held: HeldSecrets = new Map();

    ask.io.signal.throwIfAborted();

    return { ...(await planned(ask, held)), applied: null, held, commit: { committed: false } };
}

/** Plans the import, writes it and saves it; with `dryRun`, only plans it. */
export async function writeImport(ask: ImportAsk): Promise<Imported> {
    if (ask.options.dryRun) {
        return foreseen(ask);
    }

    ask.io.signal.throwIfAborted();

    const { root } = ask.found.repo;

    if (ask.creates === true) {
        return inRepoTurn(root, () => writeNewWorkspace(ask));
    }

    return (await landedApart(ask)) ?? inRepoTurn(root, () => writtenInTurn(ask));
}

import type {
    AppliedResource,
    ImportPlan,
    ImportPlanEntry,
    ImportPlanEntryClass,
    ResourcePlace,
} from '@mandor/interop-core';

import { arrangeAdded } from './arrange-added.js';
import { FolderImportTakenError } from './folder-import-taken-error.js';
import { type ImportedTrees, importedTrees } from './imported-trees.js';
import { sparingCalledModels } from './keep-called-models.js';
import { isWritable, type WritableEntry } from './writable-entry.js';
import { removeEntry, writeEntry } from './write-entry.js';

/** What runs before an entry is written, so a value it holds is safe before its file changes. */
export type KeepSecretsOf = (entry: ImportPlanEntry) => Promise<void>;

/** How a plan is applied, besides what it says. */
export type ApplyImportOptions = {
    keep?: KeepSecretsOf;
    /** Called each time an entry is on disk, or off it. */
    wrote?: () => void;
    /** Writes over the settings and the values a person set, which replacing asks for. */
    overEdits?: boolean;
};

type Applying = {
    root: string;
    workspaceId: string;
    trees: ImportedTrees;
} & Required<ApplyImportOptions>;

type Answers = Map<ImportPlanEntry, AppliedResource>;

function keepNothing(): Promise<void> {
    return Promise.resolve();
}

function tellNobody(): void {
    // Whoever counts what is written says so with `wrote`.
}

/**
 * Writes what the user accepted, in an order that cannot orphan anything: the workspace and its
 * environments first, then collections and folders, then their items, all at once, then the
 * order of each holder, the connections, the notes, the removals, and the order of the notes
 * and of the models once per level. A conflict
 * writes nothing and says so, and so does an update the plan marked as changing nothing: its
 * file is left as it is, and it answers `unchanged`. A write or removal that fails answers with
 * its reason and the rest still go. Everything answers as an `AppliedResource`, in the order of
 * `inApplyOrder`, and the ones that are `ok` are the count the import reports.
 */
export async function applyImportPlan(
    root: string,
    workspaceId: string,
    plan: ImportPlan,
    { keep = keepNothing, wrote = tellNobody, overEdits = false }: ApplyImportOptions = {},
): Promise<AppliedResource[]> {
    const trees = importedTrees(root, workspaceId);
    const applying = { root, workspaceId, trees, keep: oneAtATime(keep), wrote, overEdits };
    const entries = inApplyOrder(await sparingCalledModels(root, workspaceId, plan));
    const tree = entries.filter((entry) => turnOf(entry) <= TREE_TURN);
    const rest = entries.filter((entry) => turnOf(entry) > TREE_TURN);
    const holders = tree.filter((entry) => entry.place !== 'item');
    const items = tree.filter((entry) => entry.place === 'item');
    const answers: Answers = new Map();

    await inTurnEach(applying, holders, answers);
    await atOnce(applying, items, answers);
    await arrange(applying, tree, answers);
    await inTurnEach(applying, rest, answers);
    await arrangeFiled(applying, 'doc', entries, answers);
    await arrangeFiled(applying, 'model', entries, answers);
    await arrangeFiled(applying, 'response', entries, answers);

    return entries.map((entry) => answers.get(entry)).filter((answer) => answer !== undefined);
}

/**
 * What the rest points at goes first — the workspace file, then environments — then the
 * collection, then its folders and items as the plan lists them, parents first and each level
 * in the arrangement it came in, then connections; removals run last, on what is left.
 */
export function inApplyOrder(plan: ImportPlan): ImportPlanEntry[] {
    return [...plan.entries].toSorted((left, right) => turnOf(left) - turnOf(right));
}

/** The turn of each place. */
const ORDER: Record<ResourcePlace, number> = {
    workspace: 0,
    globals: 0,
    environment: 1,
    model: 1,
    // After every model: both are filed in one tree, read once for each.
    response: 2,
    collection: 2,
    folder: 3,
    item: 3,
    connection: 4,
    doc: 5,
    'graphql-schema': 5,
    'grpc-definition': 5,
};

/** The last turn of what hangs in the tree, whose holders are arranged once it is written. */
const TREE_TURN = 3;

/** What is listed in the order of whoever holds it. */
const LISTED: ReadonlySet<ResourcePlace> = new Set(['collection', 'folder', 'item']);

function turnOfPlace(entry: ImportPlanEntry): number {
    return ORDER[entry.place];
}

/** Every removal goes after all the places, in the order the plan lists them. */
const TURN: Record<ImportPlanEntryClass, (entry: ImportPlanEntry) => number> = {
    add: turnOfPlace,
    update: turnOfPlace,
    conflict: turnOfPlace,
    removal: () => 6,
};

function turnOf(entry: ImportPlanEntry): number {
    return TURN[entry.class](entry);
}

async function inTurnEach(
    applying: Applying,
    entries: readonly ImportPlanEntry[],
    answers: Answers,
): Promise<void> {
    for (const entry of entries) {
        answers.set(entry, await applyEntry(applying, entry));
    }
}

/** Items touch a file each, so they go together; two of one route go one after the other. */
async function atOnce(
    applying: Applying,
    items: readonly ImportPlanEntry[],
    answers: Answers,
): Promise<void> {
    const routes = Map.groupBy(items, (entry) => entry.route);

    await Promise.all([...routes.values()].map((same) => inTurnEach(applying, same, answers)));
}

/** Lists what was written in its holder's order; a holder that cannot be written fails its own. */
async function arrange(
    applying: Applying,
    entries: readonly ImportPlanEntry[],
    answers: Answers,
): Promise<void> {
    const listed = entries.filter(
        (entry) => LISTED.has(entry.place) && answers.get(entry)?.ok === true,
    );
    const { root, workspaceId } = applying;
    const routes = listed.map((entry) => entry.route);
    const failed = await arrangeAdded(root, workspaceId, routes);

    for (const entry of listed) {
        const reason = failed.get(entry.route);

        if (reason !== undefined) {
            answers.set(entry, refused(entry, reason));
        }
    }
}

type Filed = 'doc' | 'model' | 'response';

/** The tree of the workspace each place filed in folders lands in. */
const TREE_OF: Record<Filed, keyof ImportedTrees> = {
    doc: 'docs',
    model: 'models',
    response: 'responses',
};

/**
 * Orders the notes, the models or the shared responses, as the document writes them; one whose order cannot be written
 * answers with the reason, like any entry the disk does not take.
 */
async function arrangeFiled(
    { trees }: Applying,
    place: Filed,
    entries: readonly ImportPlanEntry[],
    answers: Answers,
): Promise<void> {
    const listed = entries.filter((entry) => entry.place === place);

    try {
        await trees[TREE_OF[place]].arrange(listed.map((entry) => entry.route));
    } catch (error) {
        for (const entry of listed.filter((each) => answers.get(each)?.ok === true)) {
            answers.set(entry, { ...refused(entry, reasonOf(error)), ...codeOf(error) });
        }
    }
}

/** The values are kept one entry at a time: whoever keeps them reads and writes one store. */
function oneAtATime(keep: KeepSecretsOf): KeepSecretsOf {
    let last: Promise<unknown> = Promise.resolve();

    return (entry) => {
        const run = last.then(() => keep(entry));

        last = run.catch(() => undefined);

        return run;
    };
}

async function applyEntry(applying: Applying, entry: ImportPlanEntry): Promise<AppliedResource> {
    const { root, workspaceId } = applying;

    // The tick decides before the class does: a removal starts unticked, and one nobody marked
    // must not delete a file the user kept.
    if (!entry.selected) {
        return refused(entry, 'excluded');
    }

    // It would write what the file already holds: nothing to write, and nothing to keep safe.
    if (leftAsItIs(entry)) {
        return refused(entry, 'unchanged');
    }

    if (entry.class === 'removal') {
        return answered(applying, entry, () => removeEntry(root, workspaceId, entry));
    }

    if (!isWritable(entry)) {
        return refused(entry, 'conflict');
    }

    return answered(applying, entry, () => written(applying, entry));
}

/** An update the plan marked as changing nothing: only an update carries the mark. */
function leftAsItIs(entry: ImportPlanEntry): boolean {
    return entry.class === 'update' && entry.unchanged === true;
}

function refused(entry: ImportPlanEntry, reason: string): AppliedResource {
    return { place: entry.place, route: entry.route, ok: false, reason };
}

/**
 * A failure answers for its own entry: thrown, it would leave the entries already written on disk
 * with no commit.
 */
async function answered(
    { wrote }: Applying,
    entry: ImportPlanEntry,
    carryOut: () => Promise<void>,
): Promise<AppliedResource> {
    try {
        await carryOut();
        wrote();

        return { place: entry.place, route: entry.route, ok: true };
    } catch (error) {
        return { ...refused(entry, reasonOf(error)), ...codeOf(error) };
    }
}

/** The secrets of the entry go somewhere safe before its file is written over. */
async function written(applying: Applying, entry: WritableEntry): Promise<void> {
    await applying.keep(entry);
    await writeEntry(applying.root, applying.workspaceId, entry, applying);
}

function codeOf(error: unknown): { code?: string } {
    return error instanceof Error && 'code' in error && typeof error.code === 'string'
        ? { code: error.code }
        : {};
}

/** A folder an import may not touch has a code of its own; any other failure says what it said. */
function reasonOf(error: unknown): string {
    return error instanceof FolderImportTakenError ? 'folder-taken' : String(error);
}

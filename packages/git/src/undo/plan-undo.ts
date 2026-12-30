import { blobNames, nameKey } from '../history/blob-names.js';
import { changeUnits } from '../history/change-units.js';
import type { ChangedFile, HistoryEntry } from '../history/history-entry.js';
import { sidesOf } from '../history/change-title.js';
import { subjectKindOf } from '../history/subject-kind.js';
import type { UndoKind } from '../history/undo-trailer.js';
import { currentBlobs, type DiskBlobs } from './current-blobs.js';
import { nameClashes, type Returning } from './name-clashes.js';
import { planContainers } from './plan-containers.js';
import { planEmptied } from './plan-emptied.js';
import { planFile } from './plan-file.js';
import { planOrders } from './planned-orders.js';
import { holdsVariables } from './secret-safe.js';
import { selectedFiles } from './selected-files.js';
import { undoKindOf } from './undo-scope.js';
import type { UndoBlock } from './undo-result.js';
import { emptyPlan, type UndoPlan } from './undo-plan.js';

export type UndoAsk = {
    /** The files of the change to take back; without them, all of it. */
    paths?: readonly string[] | undefined;
    /** Brings back under a free name what would share one with something of today. */
    rename?: boolean | undefined;
};

export type Undo = { plan: UndoPlan; kind: UndoKind; blocks: UndoBlock[] };

/** Files that will be on disk and were not, or with another text: their names must be free. */
function returningOf(plan: UndoPlan, files: readonly ChangedFile[]): Returning[] {
    return files.flatMap((file) =>
        file.before !== null && (plan.checkout.has(file.path) || plan.writes.has(file.path))
            ? [{ path: file.path, blob: file.before }]
            : [],
    );
}

/** What a person knows a file by: the name it had, or else the one it has. */
function calledIn(names: ReadonlyMap<string, string>, file: ChangedFile): string {
    const held = sidesOf(file)
        .toReversed()
        .flatMap((side) => names.get(nameKey(side.path, side.blob)) ?? []);

    return held[0] ?? '';
}

/** The blocks of the files that cannot go back, named as a person knows them. */
async function blocksOf(
    root: string,
    refused: readonly { file: ChangedFile; reason: UndoBlock['reason'] }[],
): Promise<UndoBlock[]> {
    const names = await blobNames(
        root,
        refused.flatMap(({ file }) => sidesOf(file)),
    );

    return refused.map(({ file, reason }) => ({ reason, name: calledIn(names, file) }));
}

/** Plans each file of `files`, and answers the ones that cannot go back. */
async function planEach(
    root: string,
    plan: UndoPlan,
    files: readonly ChangedFile[],
    now: DiskBlobs,
): Promise<UndoBlock[]> {
    const refused: { file: ChangedFile; reason: UndoBlock['reason'] }[] = [];

    for (const file of files) {
        const reason = await planFile(root, plan, file, now.get(file.path) ?? null);

        if (reason !== null) {
            refused.push({ file, reason });
        }
    }

    return blocksOf(root, refused);
}

/**
 * A moved file of variables is looked at with what it turned into: a value marked secret at its
 * new place does not come back at the old one.
 */
function seenWithArrivals(
    files: readonly ChangedFile[],
    changed: readonly ChangedFile[],
): ChangedFile[] {
    const arrived = new Map(
        changeUnits(changed)
            .filter(({ from }) => from !== undefined && holdsVariables(from.path))
            .map(({ from, file }) => [from?.path, file.after]),
    );

    return files.map((file) => ({ ...file, after: arrived.get(file.path) ?? file.after }));
}

/**
 * What taking a change back writes and deletes, decided before anything is touched: when one
 * file cannot go, the blocks say why and nothing of the plan is carried out.
 */
export async function planUndo(root: string, entry: HistoryEntry, ask: UndoAsk): Promise<Undo> {
    const files = seenWithArrivals(selectedFiles(entry.files, ask.paths), entry.files);
    const orders = entry.files.filter((file) => subjectKindOf(file.path) === 'order');
    const now = await currentBlobs(
        root,
        [...files, ...orders].map((file) => file.path),
    );
    const rev = entry.parent ?? entry.id;
    const plan = emptyPlan();
    const blocks = await planEach(root, plan, files, now);
    const returning = returningOf(plan, files);
    const containers = await planContainers(root, plan, rev, returning);
    const clashes = await nameClashes(
        root,
        plan,
        [...containers, ...returning],
        ask.rename ?? false,
    );
    const brought = returning.filter(
        (back) => files.find((file) => file.path === back.path)?.status === 'deleted',
    );

    await planOrders(root, plan, {
        entry,
        now,
        brought: [...containers, ...brought].map((back) => back.path),
        dropped: [...plan.deletes],
        whole: ask.paths === undefined,
    });

    const held = await planEmptied(root, plan, files);
    const stranded = await blocksOf(
        root,
        held.map((file) => ({ file, reason: 'changed-since' })),
    );

    return { plan, kind: undoKindOf(files), blocks: [...blocks, ...clashes, ...stranded] };
}

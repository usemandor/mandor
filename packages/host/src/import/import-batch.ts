import { collectionHomes, type ImportWay, type InteropScope } from '@mandor/interop-core';
import type { Language } from '@mandor/i18n';
import { newId } from '@mandor/schema';
import { listEnvironments, standingCollections } from '@mandor/store-fs';

import { createCopyNames, type CopyName } from './copy-names.js';
import type { TrayEntry } from './import-tray.js';
import { askedAgain, type LandingTarget } from './new-workspace.js';

/** What a document is planned with: the collections it writes over and the names of its copies. */
export type Prepared = { homes: readonly string[]; copyName: CopyName };

/** A document waiting to be written, and how it was asked to come in. */
export type ImportJob = {
    way: ImportWay;
    scope: InteropScope;
    target: LandingTarget;
    /** Its places as the batch shared them out when it started. */
    prepare: () => Promise<Prepared>;
};

export type Starting = { entry: TrayEntry; way: ImportWay };

/** What a batch is told besides its documents. */
export type BatchAsk = {
    /** The language of the window, which names the copies. */
    language: () => Language;
    /** Where an earlier start was to put a document that has not landed. */
    earlier: (id: string) => LandingTarget | undefined;
    /** Resolves once what was being written when this batch started has ended. */
    settled: () => Promise<void>;
};

type Placed = Starting & { target: LandingTarget };

type Homes = ReadonlyMap<string, readonly string[]>;

/** What the documents that land in one workspace share. */
type Group = {
    homes: () => Promise<Homes>;
    /** The names no copy may take, and every name a copy takes. */
    taken: () => Promise<Set<string>>;
};

/** Made once, when first asked for. What could not be made is made again the next time. */
function madeOnce<T>(make: () => Promise<T>): () => Promise<T> {
    let made: Promise<T> | undefined;

    return () => {
        made ??= make().catch((error: unknown) => {
            made = undefined;

            throw error;
        });

        return made;
    };
}

/** A workspace that is not there yet, or cannot be read, holds no name. */
async function namesIn(
    root: string,
    { workspaceId, creating }: LandingTarget,
): Promise<Set<string>> {
    if (creating !== undefined) {
        return new Set();
    }

    const collections = await standingCollections(root, workspaceId);
    const { environments } = await listEnvironments(root, workspaceId);

    return new Set([...collections, ...environments].map(({ name }) => name));
}

/** The folder that was picked, or else the first document, names the workspace of a batch. */
function batchName({ source, row }: TrayEntry): string {
    const path = 'files' in source ? (source.files[0]?.path ?? '') : '';
    const [folder = '', ...rest] = path.split('/');

    return rest.length > 0 ? folder : row.name;
}

/** Whether a document goes into the one workspace its batch makes in an origin. */
function sharesNew({ door, row }: TrayEntry): boolean {
    return door.scope === 'workspace' && row.holds !== 'workspace';
}

function madeFor(name: string): LandingTarget {
    return { workspaceId: newId(), creating: { name, made: false } };
}

/** The workspace each document lands in: the one of its door, or one the import makes. */
function targetsOf(
    starting: readonly Starting[],
    earlier: BatchAsk['earlier'],
): (entry: TrayEntry) => LandingTarget {
    const shared = new Map<string, LandingTarget>();
    // Those that shared a workspace share it again, so one of them makes it and the rest know.
    const again = new Map<LandingTarget, LandingTarget>();

    return (entry) => {
        const { door, origin, row } = entry;
        const before = earlier(row.id);

        if (before !== undefined) {
            const target = again.get(before) ?? askedAgain(before);

            again.set(before, target);

            return target;
        }

        if (door.scope === 'collection' && row.holds !== 'workspace') {
            return { workspaceId: door.workspaceId };
        }

        if (!sharesNew(entry)) {
            return madeFor(row.name);
        }

        const first = starting.find(
            (each) => each.entry.origin.root === origin.root && sharesNew(each.entry),
        );
        const target = shared.get(origin.root) ?? madeFor(batchName(first?.entry ?? entry));

        shared.set(origin.root, target);

        return target;
    };
}

/** A copy writes over nothing, and neither does what goes into a workspace of its own. */
function sharesPlaces({ way, target }: Placed): boolean {
    return way !== 'copy' && target.creating === undefined;
}

/** The standing collection of each one these documents bring, shared out among all of them. */
async function homesOf(
    root: string,
    workspaceId: string,
    placed: readonly Placed[],
): Promise<Homes> {
    const arriving = placed.filter(
        (each) =>
            each.entry.origin.root === root &&
            each.target.workspaceId === workspaceId &&
            sharesPlaces(each),
    );
    const collections = arriving.flatMap(({ entry }) =>
        (entry.arrivals?.collections ?? []).map((each) => ({ ...each, document: entry.row.id })),
    );

    return collectionHomes(collections, await standingCollections(root, workspaceId));
}

/**
 * The jobs of the documents started together: the places of a workspace are shared out among all
 * of them at once, so two of one source never write over the same collection. A batch behind
 * another waits for it before looking, or it would add again what the first is still writing.
 */
export function batchJobs(
    starting: readonly Starting[],
    { language, earlier, settled }: BatchAsk,
): [string, ImportJob][] {
    const targetOf = targetsOf(starting, earlier);
    const placed = starting.map((each) => ({ ...each, target: targetOf(each.entry) }));
    const groups = new Map<string, Group>();

    function groupOf({ entry, target }: Placed): Group {
        const { root } = entry.origin;
        const key = JSON.stringify([root, target.workspaceId]);
        const group = groups.get(key) ?? {
            homes: madeOnce(async () => {
                await settled();

                return homesOf(root, target.workspaceId, placed);
            }),
            taken: madeOnce(async () => {
                await settled();

                return namesIn(root, target);
            }),
        };

        groups.set(key, group);

        return group;
    }

    return placed.map((each) => [each.entry.row.id, jobOf(each, groupOf(each), language)]);
}

function jobOf(placed: Placed, group: Group, language: () => Language): ImportJob {
    const { entry, way, target } = placed;
    const copyName = madeOnce(async () => createCopyNames(await group.taken(), language()));

    return {
        way,
        scope: target.creating === undefined ? 'collection' : 'workspace',
        target,
        prepare: async () => ({
            homes: sharesPlaces(placed) ? ((await group.homes()).get(entry.row.id) ?? []) : [],
            copyName: await copyName(),
        }),
    };
}

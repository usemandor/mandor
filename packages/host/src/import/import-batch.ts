import {
    collectionHomes,
    type ImportWay,
    type InteropRead,
    type InteropScope,
} from '@mandor/interop-core';
import type { Language } from '@mandor/i18n';
import { newId } from '@mandor/schema';
import { listEnvironments, standingCollections } from '@mandor/store-fs';

import { createCopyNames, type CopyName } from './copy-names.js';
import type { TrayEntry } from './import-tray.js';
import type { LandingTarget } from './new-workspace.js';
import { arrivalsOf } from './read-facts.js';

/** What a document is planned with: the collections it writes over and the names of its copies. */
export type Prepared = { homes: readonly string[]; copyName: CopyName };

/** A document waiting to be written, and how it was asked to come in. */
export type ImportJob = {
    way: ImportWay;
    scope: InteropScope;
    target: LandingTarget;
    /** Its places as the batch shared them out when it started. */
    prepare: () => Promise<Prepared>;
    /** Its places shared out again, when one it took for free was taken meanwhile. */
    reshare: (read: InteropRead) => Promise<Prepared>;
};

export type Starting = { entry: TrayEntry; way: ImportWay };

type Homes = ReadonlyMap<string, readonly string[]>;

/** What the documents that land in one workspace share. */
type Group = {
    homes: () => Promise<Homes>;
    /** The names no copy may take, and every name a copy takes. */
    taken: () => Promise<Set<string>>;
};

/** Made once, when first asked for: before anything of its batch has landed. */
function lazy<T>(make: () => Promise<T>): () => Promise<T> {
    let made: Promise<T> | undefined;

    return () => (made ??= make());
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

/** The workspace each document lands in: the one of its door, or one the import makes. */
function targetsOf(starting: readonly Starting[]): (entry: TrayEntry) => LandingTarget {
    const shared = new Map<string, LandingTarget>();

    return (entry) => {
        const { door, origin, row } = entry;

        if (row.holds === 'workspace') {
            return { workspaceId: newId(), creating: { name: row.name, made: false } };
        }

        if (door.scope === 'collection') {
            return { workspaceId: door.workspaceId };
        }

        const [first = { entry }] = starting.filter(
            (each) => each.entry.origin.root === origin.root,
        );
        const target = shared.get(origin.root) ?? {
            workspaceId: newId(),
            creating: { name: batchName(first.entry), made: false },
        };

        shared.set(origin.root, target);

        return target;
    };
}

/** A copy writes over nothing, and neither does what goes into a workspace of its own. */
function sharesPlaces({ way }: Starting, { creating }: LandingTarget): boolean {
    return way !== 'copy' && creating === undefined;
}

async function homesOf(
    root: string,
    workspaceId: string,
    arriving: readonly (readonly [string, NonNullable<TrayEntry['arrivals']>])[],
): Promise<Homes> {
    const collections = arriving.flatMap(([document, { collections: brought }]) =>
        brought.map((each) => ({ ...each, document })),
    );

    return collectionHomes(collections, await standingCollections(root, workspaceId));
}

/**
 * The jobs of the documents started together: the places of a workspace are shared out among all
 * of them at once, so two of one source never write over the same collection.
 */
export function batchJobs(
    starting: readonly Starting[],
    language: () => Language,
): [string, ImportJob][] {
    const targetOf = targetsOf(starting);
    const placed = starting.map((each) => ({ ...each, target: targetOf(each.entry) }));
    const groups = new Map<string, Group>();

    function groupOf(root: string, target: LandingTarget): Group {
        const key = JSON.stringify([root, target.workspaceId]);
        const arriving = () =>
            placed
                .filter((each) => each.entry.origin.root === root && sharesPlaces(each, target))
                .filter((each) => each.target.workspaceId === target.workspaceId)
                .flatMap(({ entry }) =>
                    entry.arrivals === undefined ? [] : [[entry.row.id, entry.arrivals] as const],
                );
        const group = groups.get(key) ?? {
            homes: lazy(() => homesOf(root, target.workspaceId, arriving())),
            taken: lazy(() => namesIn(root, target)),
        };

        groups.set(key, group);

        return group;
    }

    return placed.map((each) => [
        each.entry.row.id,
        jobOf(each, groupOf(each.entry.origin.root, each.target), language),
    ]);
}

function jobOf(
    starting: Starting & { target: LandingTarget },
    group: Group,
    language: () => Language,
): ImportJob {
    const { entry, way, target } = starting;
    const { id } = entry.row;
    const shares = sharesPlaces(starting, target);
    const copyName = lazy(async () => createCopyNames(await group.taken(), language()));
    const scope = target.creating === undefined ? 'collection' : 'workspace';

    return {
        way,
        scope,
        target,
        prepare: async () => ({
            homes: shares ? ((await group.homes()).get(id) ?? []) : [],
            copyName: await copyName(),
        }),
        reshare: async (read) => ({
            homes: shares
                ? ((
                      await homesOf(entry.origin.root, target.workspaceId, [[id, arrivalsOf(read)]])
                  ).get(id) ?? [])
                : [],
            copyName: await copyName(),
        }),
    };
}

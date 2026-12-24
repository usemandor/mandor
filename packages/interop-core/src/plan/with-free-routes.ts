import { fitsFileName } from '@mandor/schema';

import type { ExistingResource } from '../resource/existing-resource.js';
import type { ImportResource } from '../resource/import-resource.js';
import type { ResourcePlace } from '../resource/resource-place.js';
import { pairedHomes } from './collection-homes.js';
import { fingerprintOf } from './fingerprint-of.js';
import { sourceKey } from './source-key.js';

/** The places that cannot share a name with each other: a folder and an item are one row. */
const SPACE: Partial<Record<ResourcePlace, string>> = {
    connection: 'connection',
    doc: 'doc',
    environment: 'environment',
    folder: 'node',
    item: 'node',
};

/**
 * How the file of a route is named, for the places whose resources may take another one, and what
 * tells that the workspace already says the same word for word.
 */
type Movable = {
    extension: (leaf: string) => string;
    added: string;
    print: (resource: ImportResource) => string | undefined;
};

const SLUG: Movable = { extension: () => '', added: '.yaml', print: () => undefined };

const NOTE: Movable = {
    extension: (leaf) => leaf.slice(leaf.lastIndexOf('.')),
    added: '',
    print: (resource) => fingerprintOf({ text: resource.fields['text'] }),
};

/** A folder is not here: one that meets a folder updates it. */
const MOVABLE: Partial<Record<ResourcePlace, Movable>> = {
    connection: SLUG,
    doc: NOTE,
    environment: SLUG,
    item: SLUG,
};

/** What the pass knows: what stands, what the document brings and what has been given out. */
type Ground = {
    standing: ReadonlyMap<string, readonly ExistingResource[]>;
    arriving: ReadonlySet<string>;
    given: Set<string>;
};

/** Where a resource asks to be: the route it brought, and the route it will land on. */
type Asking = { resource: ImportResource; movable: Movable; landing: string };

/** Two names one system of three takes for one file are one key. */
function keyOf(place: ResourcePlace, route: string): string | undefined {
    const space = SPACE[place];

    return space === undefined ? undefined : `${space}\n${route.normalize('NFC').toLowerCase()}`;
}

/**
 * Where each resource will be once its collection is placed, or nothing inside a collection
 * that is new, where nothing can be in the way.
 */
function landingOf(
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
): (resource: ImportResource) => string | undefined {
    const collections = resources.filter((resource) => resource.place === 'collection');
    const homes = pairedHomes(
        collections,
        existing.filter((each) => each.place === 'collection'),
    );
    const moved = new Map(collections.map((each) => [each.route, homes.get(each)?.route]));

    return (resource) => {
        const [first = ''] = resource.route.split('/');
        const under = SPACE[resource.place] === 'node' && moved.has(first);
        const home = moved.get(first);

        if (!under) {
            return resource.route;
        }

        return home === undefined ? undefined : `${home}${resource.route.slice(first.length)}`;
    };
}

/** The route with a number on its last name, cut so the file it names can still be made. */
function numbered(route: string, count: number, movable: Movable): string {
    const cut = route.lastIndexOf('/') + 1;
    const leaf = route.slice(cut);
    const extension = movable.extension(leaf);
    const tail = `-${String(count)}${extension}`;
    const stem = Array.from(leaf.slice(0, leaf.length - extension.length));

    while (!fitsFileName(`${stem.join('')}${tail}${movable.added}`)) {
        stem.pop();
    }

    return `${route.slice(0, cut)}${stem.join('').replace(/-+$/, '')}${tail}`;
}

/** A note the workspace already says, word for word. */
function saidBy(standing: readonly ExistingResource[], print: string | undefined): boolean {
    return print !== undefined && standing.some((each) => each.fingerprint === print);
}

function ownsIt(resource: ImportResource, route: string): (each: ExistingResource) => boolean {
    const source = sourceKey(resource.origin);

    return (each) =>
        each.route === route && each.origin !== undefined && sourceKey(each.origin) === source;
}

/** Nobody else holds it, and no other resource of the document brought it or was given it. */
function isFree(
    { resource, landing }: Asking,
    ground: Ground,
    key: string,
    moved: boolean,
): boolean {
    const brought = moved && ground.arriving.has(key);
    const standing = ground.standing.get(key) ?? [];

    return !brought && !ground.given.has(key) && standing.every(ownsIt(resource, landing));
}

/** The first route that is free or already its own, or nothing for a note already there. */
function freeRoute(asking: Asking, ground: Ground): string | undefined {
    const { resource, movable } = asking;
    const print = movable.print(resource);

    for (let count = 1; ; count += 1) {
        const first = count === 1;
        const route = first ? resource.route : numbered(resource.route, count, movable);
        const landing = first ? asking.landing : numbered(asking.landing, count, movable);
        const key = keyOf(resource.place, landing) ?? landing;

        if (saidBy(ground.standing.get(key) ?? [], print)) {
            return undefined;
        }

        if (isFree({ ...asking, landing }, ground, key, !first)) {
            ground.given.add(key);

            return route;
        }
    }
}

/** The resource where it may be written, or nothing when there is no need to write it. */
function settled(
    resource: ImportResource,
    landing: string | undefined,
    ground: Ground,
): ImportResource[] {
    const movable = MOVABLE[resource.place];

    if (movable === undefined || landing === undefined) {
        return [resource];
    }

    const route = freeRoute({ resource, movable, landing }, ground);

    if (route === undefined) {
        return [];
    }

    return [route === resource.route ? resource : { ...resource, route }];
}

/** A connection names the environment it uses by its route, so it follows one that moved. */
function following(
    resources: readonly ImportResource[],
    moves: ReadonlyMap<string, string>,
): ImportResource[] {
    return resources.map((resource) => {
        const named = resource.fields['environmentId'];
        const to =
            typeof named === 'string'
                ? moves.get(`${sourceKey(resource.origin)}\n${named}`)
                : undefined;

        if (resource.place !== 'connection' || to === undefined) {
            return resource;
        }

        return { ...resource, fields: { ...resource.fields, environmentId: to } };
    });
}

function groundOf(
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
    landing: (resource: ImportResource) => string | undefined,
): Ground {
    const standing = Map.groupBy(existing, (each) => keyOf(each.place, each.route) ?? '');
    const arriving = resources.map((resource) => keyOf(resource.place, landing(resource) ?? ''));

    return {
        standing,
        arriving: new Set(arriving.filter((key) => key !== undefined)),
        given: new Set(),
    };
}

/**
 * The resources with nothing on a route held by anyone else: each takes the first that is free or
 * already its own. A folder is left where it is, and a collection is placed by the plan. A note
 * the workspace already holds word for word is not brought again. It runs before the plan.
 */
export function withFreeRoutes(
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
): readonly ImportResource[] {
    const landing = landingOf(resources, existing);
    const ground = groundOf(resources, existing, landing);
    const moves = new Map<string, string>();
    const placed = resources.flatMap((resource) => {
        const out = settled(resource, landing(resource), ground);

        for (const moved of out) {
            if (resource.place === 'environment' && moved.route !== resource.route) {
                moves.set(`${sourceKey(resource.origin)}\n${resource.route}`, moved.route);
            }
        }

        return out;
    });

    return following(placed, moves);
}

import type { ExistingResource } from '../resource/existing-resource.js';
import type { ImportResource } from '../resource/import-resource.js';
import { spotOf } from './spot-of.js';

/** What the document brings, where it lands, and what the workspace holds already. */
type Landing = {
    brought: readonly ImportResource[];
    aligned: readonly ImportResource[];
    standing: ReadonlySet<string>;
};

/**
 * Where the resources land, without the folders an import would make for nothing: one the
 * workspace does not hold, that the document puts something in, when all of it is somewhere else
 * already. A folder the document brings empty is made.
 */
export function withoutEmptiedFolders(
    brought: readonly ImportResource[],
    aligned: readonly ImportResource[],
    existing: readonly ExistingResource[],
): readonly ImportResource[] {
    const landing = { brought, aligned, standing: new Set(existing.map(spotOf)) };

    return aligned.filter((resource) => resource.place !== 'folder' || holds(resource, landing));
}

/** Whether a folder stands already, is brought empty, or keeps something of what is put in it. */
function holds(folder: ImportResource, landing: Landing): boolean {
    const inside = `${folder.route}/`;
    const put = landing.brought.flatMap(({ route }, index) =>
        route.startsWith(inside) ? [index] : [],
    );

    if (landing.standing.has(spotOf(folder)) || put.length === 0) {
        return true;
    }

    return put.some((index) => {
        const landed = landing.aligned[index];

        return (
            landed !== undefined &&
            landed.route.startsWith(inside) &&
            (landed.place !== 'folder' || holds(landed, landing))
        );
    });
}

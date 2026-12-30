import type { ExistingResource } from '../resource/existing-resource.js';
import type { ImportResource } from '../resource/import-resource.js';
import { spotOf } from './spot-of.js';

/** The routes of the folders a resource is in, the outermost first. */
function foldersAbove({ route }: ImportResource): string[] {
    const segments = route.split('/');

    return segments.slice(1).map((_, index) => segments.slice(0, index + 1).join('/'));
}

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
    const standing = new Set(existing.map(spotOf));
    const filled = new Set(brought.flatMap(foldersAbove));
    const lasts = (resource: ImportResource): boolean =>
        resource.place !== 'folder' ||
        standing.has(spotOf(resource)) ||
        !filled.has(resource.route);
    const needed = new Set(aligned.filter(lasts).flatMap(foldersAbove));

    return aligned.filter((resource) => lasts(resource) || needed.has(resource.route));
}

import { slugify } from '../id/slugify.js';

/** The segment of an origin whose name leaves no letter nor digit to build one from. */
const UNNAMED_ORIGIN = 'origin';

/**
 * The segment an origin takes in the address of a resource. An origin may be called anything that
 * is not blank, a lone emoji included, and `slugify` throws only for such a name.
 */
export function originSegment(name: string): string {
    try {
        return slugify(name);
    } catch {
        return UNNAMED_ORIGIN;
    }
}

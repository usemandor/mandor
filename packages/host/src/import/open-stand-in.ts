import { unpackagedVariable } from '../runtime/unpackaged-variable.js';

/** Set by the runs that stand in for the user, and by nothing else. */
const STAND_IN = 'MANDOR_OPEN_DIR';

/**
 * The folder the open dialog answers with when nobody is there to pick one: an end-to-end run
 * names it and a pick of a folder answers at once with it, without showing anything. Empty is
 * the same as unset, and an installed app never has one.
 */
export function openStandIn(): string | null {
    const folder = unpackagedVariable(STAND_IN);

    if (folder === undefined || folder === '') {
        return null;
    }

    return folder;
}

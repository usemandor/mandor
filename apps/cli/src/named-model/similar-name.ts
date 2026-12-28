import { closestMatch } from 'leven';

/** How many letters of a name may be off and still be taken for a slip of another. */
const NEAR = 3;

/** The model a name that calls none was most likely written for. */
export function similarName(name: string, names: readonly string[]): { similar?: string } {
    const maxDistance = Math.min(NEAR, Math.ceil(name.length / NEAR));
    const near =
        names.find((each) => each.toLowerCase() === name.toLowerCase()) ??
        closestMatch(name, names, { maxDistance });

    return near === undefined ? {} : { similar: near };
}

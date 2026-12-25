/**
 * How many characters of paths one call of git takes: half of what a command line of Windows
 * holds, and some hundred files, which git writes down in a quarter of a second.
 */
const PART_ROOM = 16_000;

/** The paths in their order, split where one call of git could not name any more of them. */
export function pathParts(paths: readonly string[]): string[][] {
    const parts: string[][] = [];
    let part: string[] = [];
    let taken = 0;

    for (const path of paths) {
        if (part.length === 0 || taken + path.length > PART_ROOM) {
            part = [];
            taken = 0;
            parts.push(part);
        }

        part.push(path);
        taken += path.length;
    }

    return parts;
}

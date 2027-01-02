/** As many protocols, and as long, as a connection keeps. */
const MOST_PROTOCOLS = 8;
const LONGEST_NAME = 255;

/** The protocol names of one line, or nothing when it holds none. */
export function alpnOf(text: string): string[] | undefined {
    const names = text
        .split(/\s+/u)
        .filter((name) => name !== '')
        .map((name) => name.slice(0, LONGEST_NAME))
        .slice(0, MOST_PROTOCOLS);

    return names.length === 0 ? undefined : names;
}

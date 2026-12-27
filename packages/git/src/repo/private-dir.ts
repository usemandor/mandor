/** Secrets and session state live here, inside the repo. Committing them would publish them. */
export const PRIVATE_DIR = '.mandor';

/** The line that keeps the private directory out of every commit, wherever git reads ignore rules. */
export const PRIVATE_RULE = `${PRIVATE_DIR}/`;

/**
 * Every name that reaches the private directory, as git is asked for them. Windows and macOS hold
 * `.MANDOR` and `.mandor` as one folder, and Windows also answers to the short name it gives it,
 * `MANDOR~1`: a path someone else wrote either way lands in that same folder.
 */
export const PRIVATE_PATHSPECS = [`:(icase)${PRIVATE_DIR}`, ':(icase)mandor~*'];

const PRIVATE_NAME = /^(\.mandor|mandor~\d+)$/i;

/** Whether an entry at the root of a repo is the private directory, under any of its names. */
export function isPrivateEntry(name: string): boolean {
    return PRIVATE_NAME.test(name);
}

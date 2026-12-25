/** Secrets and session state live here, inside the repo. Committing them would publish them. */
export const PRIVATE_DIR = '.mandor';

/** The line that keeps the private directory out of every commit, wherever git reads ignore rules. */
export const PRIVATE_RULE = `${PRIVATE_DIR}/`;

/**
 * How git is asked for the private directory. Windows and macOS hold `.MANDOR` and `.mandor` as
 * one folder, so the same name written in another case by someone else is that folder too.
 */
export const PRIVATE_PATHSPEC = `:(icase)${PRIVATE_DIR}`;

/** Whether an entry at the root of a repo is the private directory, however its name is written. */
export function isPrivateEntry(name: string): boolean {
    return name.toLowerCase() === PRIVATE_DIR;
}

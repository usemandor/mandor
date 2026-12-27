import { dirname, join } from 'node:path';

/**
 * The working copy of an origin of an app is a sibling of its local one: the container of the
 * app holds repos, and a copy of an origin is never nested inside another repo. Said from the
 * folder of the local origin, so whoever reads the list of the app finds the same place the app
 * does, wherever the system keeps the documents folder.
 */
export function originRootBeside(localRoot: string, id: string): string {
    return join(dirname(localRoot), id);
}

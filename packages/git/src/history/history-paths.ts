import { globalsFile, repoFile } from '@mandor/store-fs';

/** What of a repo is the work of a person: what the history of an origin is read over. */
export const HISTORY_PATHS = [repoFile(''), globalsFile(''), 'workspaces'];

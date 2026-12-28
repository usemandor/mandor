import { use } from 'react';

import { ConflictFileContext, type ConflictFileScope } from '../lib/conflict-file-context.js';

export function useConflictFile(): ConflictFileScope {
    const file = use(ConflictFileContext);

    if (file === null) {
        throw new Error('a row of a conflict is drawn inside its file');
    }

    return file;
}

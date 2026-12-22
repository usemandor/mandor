import type { ScriptVariables } from '@mandor/runner';

import type { UnreadableDeps } from '../notice/unreadable-files.js';

/** Where the app keeps what belongs to no origin, and the folder its origins are copied into. */
export type OriginHandlerDeps = UnreadableDeps & {
    repoFolder: string;
    userDataDir: string;
    /** What scripts set in an origin goes with it when it is removed. */
    scriptVariables: Pick<ScriptVariables, 'clear'>;
};

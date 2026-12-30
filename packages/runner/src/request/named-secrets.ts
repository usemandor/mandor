import type { EnvironmentScope } from '../environment/environment-scope.js';
import type { SendGuard } from './guarded-resolution.js';

/** A secret a send resolved with: the name of its variable and its value. */
export type NamedSecret = readonly [name: string, value: string];

/** What says which secrets a resolution used: its environment and what scripts set. */
type Resolved = {
    scope: Pick<EnvironmentScope, 'secrets' | 'secretNames' | 'globals' | 'handed'>;
    script: SendGuard['script'];
};

/**
 * The secrets a send resolves with, by the name of their variable: the kept ones of the globals
 * and of the environment, and what a script or the caller set under a name marked secret. Whoever
 * remembers the send writes the name where the value went.
 */
export function namedSecretsOf({ scope, script }: Resolved): NamedSecret[] {
    const marked = new Set(scope.secretNames);
    const set = Object.entries({ ...scope.handed, ...script }).filter(([name]) => marked.has(name));

    return [...Object.entries({ ...scope.globals.secrets, ...scope.secrets }), ...set];
}

import type { ErrorCode, ScriptVariablePreview } from '@mandor/ipc';
import type {
    AuthConfig,
    Environment,
    FolderChainLevel,
    RequestLine,
    RequestScripts,
    Variable,
} from '@mandor/schema';

/**
 * What a tab of a group edits on its way to disk: `null` hands the auth back to the level above,
 * and takes the scripts out of the file once none is left.
 */
export type TypedChainEdit = {
    auth?: AuthConfig | null;
    headers?: RequestLine[];
    scripts?: RequestScripts | null;
    variables?: Variable[];
};

export type EnvSlice = {
    activeEnvironmentIds: Record<string, string>;
    environments: Environment[];
    error: ErrorCode | null;
    /**
     * The chain above each place a tab showed, by `chainKey`: what its fields resolve against
     * beside the environment. Read once per place, and again when disk changes under it.
     */
    folderChains: Record<string, FolderChainLevel[]>;
    /** The environment each workspace takes when nobody chose one, by workspace id. */
    defaultEnvironmentIds: Record<string, string>;
    /** The globals of the origin, every secret with an empty value: the level below the collection. */
    globals: Variable[];
    /**
     * The workspace whose environments and choices were read last, refused or not: what dials on
     * its own waits for it, as before that nobody knows what the window chose.
     */
    readWorkspaceId: string | null;
    /**
     * What scripts set, by workspace and then by environment (`''` for none): the strongest
     * level of the scope. Main holds the values; each push of a send replaces its list here.
     */
    scriptVariables: Record<string, Record<string, ScriptVariablePreview[]>>;
    /**
     * How many times a secret value was written from this window. The window never holds one, so
     * this is all it can tell what hangs from a secret that it may have changed.
     */
    secretWrites: number;
    /** What was typed in a group and is not on file yet, by `chainKey`: it shows over any read. */
    typedChains: Record<string, TypedChainEdit>;
};

export function initialEnvSlice(): EnvSlice {
    return {
        activeEnvironmentIds: {},
        environments: [],
        error: null,
        folderChains: {},
        defaultEnvironmentIds: {},
        globals: [],
        readWorkspaceId: null,
        scriptVariables: {},
        secretWrites: 0,
        typedChains: {},
    };
}

/**
 * A read that was refused, of the workspace it was for: the list of another one does not stay on
 * screen under its name, where it would be edited as its own.
 */
export function refusedRead(
    state: EnvSlice,
    workspaceId: string,
    error: ErrorCode,
): Pick<EnvSlice, 'environments' | 'error' | 'readWorkspaceId'> {
    const environments = state.readWorkspaceId === workspaceId ? state.environments : [];

    return { environments, error, readWorkspaceId: workspaceId };
}

/** A written list that brings the value of a secret counts as one write more. */
export function secretWritesAfter(state: EnvSlice, written: readonly Variable[] = []): number {
    const brought = written.some((variable) => variable.secret && variable.value !== '');

    return brought ? state.secretWrites + 1 : state.secretWrites;
}

/** The environment chosen for each workspace, with the choice of one changed; null takes it away. */
export function changedActive(
    active: Record<string, string>,
    workspaceId: string,
    environmentId: string | null,
): Record<string, string> {
    if (environmentId !== null) {
        return { ...active, [workspaceId]: environmentId };
    }

    return Object.fromEntries(Object.entries(active).filter(([id]) => id !== workspaceId));
}

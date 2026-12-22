import type { ErrorCode } from '@mandor/ipc';
import type {
    AuthConfig,
    Environment,
    FolderChainLevel,
    RequestLine,
    RequestScripts,
    Variable,
} from '@mandor/schema';

/** A value a script set, as the window sees it: cut short and redacted in main. */
export type ScriptVariablePreview = { name: string; preview: string };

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
     * What scripts set, by workspace and then by environment (`''` for none): the strongest
     * level of the scope. Main holds the values; each push of a send replaces its list here.
     */
    scriptVariables: Record<string, Record<string, ScriptVariablePreview[]>>;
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
        scriptVariables: {},
        typedChains: {},
    };
}

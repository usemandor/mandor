/** Where the values a script set live: one origin, one workspace, one environment. */
export type ScriptVariablesPlace = {
    origin: string;
    workspaceId: string;
    environmentId: string | null;
};

/** What a clear covers: an environment, every one of a workspace, or everything of an origin. */
export type ScriptVariablesArea = {
    origin: string;
    workspaceId?: string;
    environmentId?: string | null;
};

function pathOf({ origin, workspaceId, environmentId }: ScriptVariablesArea): string[] {
    if (workspaceId === undefined) {
        return [origin];
    }

    return environmentId === undefined
        ? [origin, workspaceId]
        : [origin, workspaceId, environmentId ?? ''];
}

/** The name of a place, in memory and in the file that keeps it. */
export function scriptPlaceKey(place: ScriptVariablesPlace): string {
    return JSON.stringify(pathOf(place));
}

/**
 * How the key of every place of an area starts. It is the same list without its closing bracket,
 * so an id that is the beginning of another one never answers for it: the quote is part of it.
 */
export function scriptAreaPrefix(area: ScriptVariablesArea): string {
    return JSON.stringify(pathOf(area)).slice(0, -1);
}

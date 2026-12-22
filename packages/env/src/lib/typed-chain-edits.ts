import type {
    AuthConfig,
    FolderChainLevel,
    FolderChainSettings,
    RequestLine,
    RequestScripts,
    Variable,
} from '@mandor/schema';

import { envStore } from '../env-store.js';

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

/**
 * Shows an edit of a group at once in the chain every field of it reads, and holds it there: no
 * read of the disk paints over it until `forgetTyped` lets it go. A reader that saw the disk for
 * one draw would take it as a change of somebody else, and an open text would lose its caret.
 */
export function showTyped(key: string, edit: TypedChainEdit): void {
    envStore.setState((state) => {
        const chain = state.folderChains[key];
        const typed = { ...state.typedChains[key], ...edit };

        return {
            typedChains: { ...state.typedChains, [key]: typed },
            ...(chain === undefined
                ? {}
                : { folderChains: { ...state.folderChains, [key]: withTyped(chain, edit) } }),
        };
    });
}

/**
 * Lets go of what an edit typed, so the disk is what shows from the next read on. A field typed
 * over since then belongs to a later edit, and stays held.
 */
export function forgetTyped(key: string, edit: TypedChainEdit): void {
    envStore.setState((state) => {
        const { [key]: typed = {}, ...others } = state.typedChains;
        const newer = Object.entries(typed).filter(
            ([field, value]) => edit[field as keyof TypedChainEdit] !== value,
        );

        return {
            typedChains:
                newer.length === 0 ? others : { ...others, [key]: Object.fromEntries(newer) },
        };
    });
}

/** The first level of the chain of a group is the group itself: that is the one being edited. */
export function withTyped(
    levels: FolderChainLevel[],
    edit: TypedChainEdit | undefined,
): FolderChainLevel[] {
    const [own, ...above] = levels;

    if (own === undefined || edit === undefined) {
        return levels;
    }

    return [{ ...own, settings: editedSettings(own.settings, edit) }, ...above];
}

function editedSettings(settings: FolderChainSettings, edit: TypedChainEdit): FolderChainSettings {
    const { auth, scripts, ...rest } = { ...settings, ...edit };

    return {
        ...rest,
        ...(auth ? { auth } : {}),
        ...(scripts ? { scripts } : {}),
    };
}

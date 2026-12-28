import type { FolderChainLevel, FolderChainSettings } from '@mandor/schema';

import type { TypedChainEdit } from '../env.slice.js';
import { envStore } from '../env-store.js';
import { chainKey } from './chain-key.js';

/**
 * Shows an edit of a group at once in every chain that holds the group, its own and those of the
 * folders under it, and holds it there: no read of the disk paints over it until `forgetTyped`
 * lets it go. A reader that saw the disk for one draw would take it as a change of somebody else,
 * and an open text would lose its caret.
 */
export function showTyped(key: string, edit: TypedChainEdit): void {
    envStore.setState((state) => {
        const workspaceId = key.slice(0, key.indexOf('\n'));
        const typedChains = {
            ...state.typedChains,
            [key]: { ...state.typedChains[key], ...edit },
        };
        const chains = Object.entries(state.folderChains).map(
            ([other, chain]): [string, FolderChainLevel[]] => [
                other,
                other.startsWith(`${workspaceId}\n`)
                    ? withTyped(chain, workspaceId, { [key]: typedChains[key] })
                    : chain,
            ],
        );

        return { typedChains, folderChains: Object.fromEntries(chains) };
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

/** The chain with what is typed in any folder of it shown on that level. */
export function withTyped(
    levels: FolderChainLevel[],
    workspaceId: string,
    typed: Readonly<Record<string, TypedChainEdit | undefined>>,
): FolderChainLevel[] {
    const edited = levels.map((level) => {
        const edit =
            'path' in level.place ? typed[chainKey(workspaceId, level.place.path)] : undefined;

        return edit === undefined
            ? level
            : { ...level, settings: editedSettings(level.settings, edit) };
    });

    return edited.every((level, at) => level === levels[at]) ? levels : edited;
}

function editedSettings(settings: FolderChainSettings, edit: TypedChainEdit): FolderChainSettings {
    const { auth, scripts, ...rest } = { ...settings, ...edit };

    return {
        ...rest,
        ...(auth ? { auth } : {}),
        ...(scripts ? { scripts } : {}),
    };
}

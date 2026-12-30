import type { OpenFolders } from '../sidebar/open-folders.js';
import { NO_OPEN_FOLDERS } from '../sidebar/open-folders.slice.js';
import { useShellStore } from './useShellStore.js';

/** The folders left open in one tree of a workspace. */
export function useOpenFolders(workspaceId: string, tree: string): OpenFolders {
    return useShellStore((state) => state.openFolders[workspaceId]?.[tree] ?? NO_OPEN_FOLDERS);
}

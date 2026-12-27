import type { Parked } from './workspace/parked-layouts.js';

export type WorkspaceSlice = {
    activeWorkspaceId: string | null;
    /** The arrangement of each workspace the window is not in, kept for when it comes back. */
    parked: Parked;
};

export function initialWorkspaceSlice(): WorkspaceSlice {
    return { activeWorkspaceId: null, parked: {} };
}

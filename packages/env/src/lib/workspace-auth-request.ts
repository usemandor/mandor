import { createDoorbell } from '@mandor/ui';

/**
 * The doorbell of the auth of the open workspace. The line of its row menu unmounts the moment
 * it is chosen, so it rings and the dialog the app keeps mounted opens.
 */
const AUTH_REQUESTED = createDoorbell<undefined>();

/** Rings for the auth of the open workspace. */
export function requestWorkspaceAuth(): void {
    AUTH_REQUESTED.ring(undefined);
}

/** Listens for the doorbell and returns its way out. */
export function onWorkspaceAuthRequested(handler: () => void): () => void {
    return AUTH_REQUESTED.listen(handler);
}

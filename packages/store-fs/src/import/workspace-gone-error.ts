/** The workspace an import was for was deleted while it was being put together. */
export class WorkspaceGoneError extends Error {
    constructor(readonly workspaceId: string) {
        super(`the workspace ${workspaceId} is gone`);
        this.name = 'WorkspaceGoneError';
    }
}

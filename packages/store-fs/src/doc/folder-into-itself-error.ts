/** A folder asked to move into itself or into one inside it. */
export class FolderIntoItselfError extends Error {
    constructor(readonly path: string) {
        super(`A folder cannot move inside itself: ${path}`);
        this.name = 'FolderIntoItselfError';
    }
}

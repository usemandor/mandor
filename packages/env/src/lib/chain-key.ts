/** The key a chain is kept under: the workspace and the folder, never shown to anyone. */
export function chainKey(workspaceId: string, parentPath: string | null): string {
    return `${workspaceId}\n${parentPath ?? ''}`;
}

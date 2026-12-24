import { createDeclarations } from '@mandor/shell';

/**
 * Actions the workspaces page offers beside the way a workspace is born: what the app can bring
 * in as a workspace of its own. They make one; what acts on the open workspace stands in the
 * menu of its row.
 */
export const workspaceListActionDeclarations = createDeclarations<{ id: string }, 'content'>();

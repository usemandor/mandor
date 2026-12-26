import { createDeclarations } from '@mandor/shell';

/**
 * Lines of the menu of the open workspace in the workspaces page. The page is shared by the two
 * apps, so what each app does with a workspace is declared from its tree, and the menu draws
 * whatever is declared without knowing a single name.
 */
export const workspacePanelActionDeclarations = createDeclarations<{ id: string }, 'content'>();

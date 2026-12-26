import { createDeclarations } from '@mandor/shell';

/**
 * The sentence under the title of the workspaces page: what a workspace of this app is made of,
 * which each app says in its own words.
 */
export const workspaceSentenceDeclarations = createDeclarations<{ id: string }, 'content'>();

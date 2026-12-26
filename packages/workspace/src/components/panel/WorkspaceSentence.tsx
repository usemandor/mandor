import { useDeclaration } from '@mandor/shell';
import type { PropsWithChildren } from 'react';

import { workspaceSentenceDeclarations } from '../../sentence.js';

/** Declares the sentence of the workspaces page while it is mounted. */
export function WorkspaceSentence({ children }: PropsWithChildren) {
    useDeclaration(workspaceSentenceDeclarations, { id: 'sentence' }, 'content', children);

    return null;
}

import { useDeclaration } from '@mandor/shell';
import type { PropsWithChildren } from 'react';

import { workspacePanelActionDeclarations } from '../../panel-actions.js';

type WorkspacePanelActionProps = PropsWithChildren<{ id: string }>;

/** Declares a line of the menu of the open workspace while it is mounted. */
export function WorkspacePanelAction({ children, id }: WorkspacePanelActionProps) {
    useDeclaration(workspacePanelActionDeclarations, { id }, 'content', children);

    return null;
}

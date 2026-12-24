import { useDeclaredList } from '@mandor/shell';
import { PageDescription } from '@mandor/ui';

import { workspaceSentenceDeclarations } from '../../sentence.js';

/** The sentence the app declared for the workspaces page; an app that declares none shows none. */
export function WorkspaceDescription() {
    const [sentence] = useDeclaredList(workspaceSentenceDeclarations);

    if (sentence === undefined) {
        return null;
    }

    return <PageDescription>{sentence.content}</PageDescription>;
}

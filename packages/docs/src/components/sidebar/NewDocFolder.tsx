import { useMessages } from '@mandor/i18n';
import { fireAndForget, makeFiledFolder, NewFiledButton } from '@mandor/shell';

import { docTree } from '../../lib/doc-tree.js';

/** Makes a folder of docs at the top, from the header of the section. */
export function NewDocFolder() {
    const messages = useMessages('docs');

    return (
        <NewFiledButton
            icon="add-folder"
            label={messages('newFolder')}
            onMake={(workspaceId) => {
                const name = messages('newFolder');

                fireAndForget(makeFiledFolder(docTree, workspaceId, name));
            }}
        />
    );
}

import { useMessages } from '@mandor/i18n';
import { fireAndForget, makeFiledFolder, NewFiledButton } from '@mandor/shell';

import { modelTree } from '../../lib/model-tree.js';

/** Makes a folder of models at the top, from the header of the section. */
export function NewModelFolder() {
    const messages = useMessages('models');

    return (
        <NewFiledButton
            icon="add-folder"
            label={messages('newFolder')}
            onMake={(workspaceId) => {
                const name = messages('newFolder');

                fireAndForget(makeFiledFolder(modelTree, workspaceId, name));
            }}
        />
    );
}

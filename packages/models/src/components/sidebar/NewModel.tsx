import { useMessages } from '@mandor/i18n';
import { fireAndForget, NewFiledButton } from '@mandor/shell';

import { createModel } from '../../lib/create-model.js';

/** Makes one model, from the header of the section. */
export function NewModel() {
    const messages = useMessages('models');

    return (
        <NewFiledButton
            icon="add"
            label={messages('newModel')}
            onMake={(workspaceId) => {
                fireAndForget(createModel(workspaceId, messages('modelName')));
            }}
        />
    );
}

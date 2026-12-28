import { useMessages } from '@mandor/i18n';
import { FoldAllButton } from '@mandor/shell';

import { foldWorkspaceModels } from '../../lib/fold-workspace-models.js';

/** Closes every folder of the models of the workspace at once, after what makes one. */
export function FoldModelsEntry() {
    const messages = useMessages('models');

    return <FoldAllButton label={messages('foldModels')} onFold={foldWorkspaceModels} />;
}

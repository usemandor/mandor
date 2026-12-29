import { useMessages } from '@mandor/i18n';
import { FoldAllButton } from '@mandor/shell';

import { foldWorkspaceModels } from '../../lib/fold-workspace-models.js';
import { responsesListed } from '../../lib/response-listing.js';

/** Closes every folder of the section at once, after what makes one. */
export function FoldModelsEntry() {
    const messages = useMessages('models');

    const label = messages(responsesListed() ? 'foldComponents' : 'foldModels');

    return <FoldAllButton label={label} onFold={foldWorkspaceModels} />;
}

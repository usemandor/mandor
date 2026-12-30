import { useMessages } from '@mandor/i18n';
import { FoldAllButton } from '@mandor/shell';

import { foldWorkspaceCollections } from '../../lib/fold-workspace-collections.js';

/**
 * Closes every collection and folder of the workspace at once, beside the entry that makes one.
 * A tree opened deep in many places is read again from its first level, one collection a line.
 */
export function FoldCollectionsEntry() {
    const messages = useMessages('collections');

    return <FoldAllButton label={messages('foldCollections')} onFold={foldWorkspaceCollections} />;
}

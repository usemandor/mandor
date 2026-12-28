import { EntityConflictMark, useTab } from '@mandor/shell';

import { docEntity } from '../../lib/doc-entity.js';
import { docNameOf, docWorkspaceOf } from '../../lib/doc-resource.js';

/** The mark the tab of a doc wears while its changes clash, the same one its row wears. */
export function DocTabMark() {
    const { resource } = useTab();

    return <EntityConflictMark entity={docEntity(docWorkspaceOf(resource), docNameOf(resource))} />;
}

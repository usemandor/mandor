import { EntityConflictMark, useTab } from '@mandor/shell';
import { parseResourceUri } from '@mandor/schema';

import { connectionEntity } from '../../lib/connection-entity.js';
import { connectionIdOf } from '../../lib/connection-resource.js';

/** The mark the tab of a connection wears while its changes clash, the same one its row wears. */
export function TabConflictMark() {
    const { resource } = useTab();
    const parts = parseResourceUri(resource);
    const workspaceId = 'workspace' in parts ? parts.workspace : '';

    return <EntityConflictMark entity={connectionEntity(workspaceId, connectionIdOf(resource))} />;
}

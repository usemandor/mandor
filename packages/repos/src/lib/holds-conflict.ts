import type { ChangedEntity } from '@mandor/schema';
import { bridge } from '@mandor/shell';

/**
 * Whether the open origin still keeps the clash a link names, asked before the link opens a tab
 * that would have nothing in it. A clash is kept under the workspace it clashed in, so a link
 * that names the right id under another workspace holds nothing. The globals belong to none, so
 * their clash is held under any.
 */
export async function holdsConflict(workspaceId: string, id: string): Promise<boolean> {
    const list = await bridge.conflict.list();

    return (
        list.ok && list.value.some((clash) => clash.id === id && isUnder(clash.entity, workspaceId))
    );
}

function isUnder(entity: ChangedEntity, workspaceId: string): boolean {
    if (entity.area === 'globals') {
        return true;
    }

    return 'workspaceId' in entity && entity.workspaceId === workspaceId;
}

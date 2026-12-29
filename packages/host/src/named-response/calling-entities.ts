import type { ChangedEntity } from '@mandor/schema';
import { responseUses } from '@mandor/store-fs';

/** The requests that call a shared response, as the window names what changed. */
export async function callingEntities(
    root: string,
    workspaceId: string,
    name: string,
): Promise<ChangedEntity[]> {
    const uses = await responseUses(root, workspaceId, name);

    return uses.map(({ entity }) => entity);
}

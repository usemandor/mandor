import { bridge, onceOnDisk } from '@mandor/shell';

type Read = Parameters<typeof bridge.collections.readItem>[0];
type Write = Parameters<typeof bridge.collections.writeItem>[0];

/** The one way the file of an item is read: never ahead of what puts it where it is asked. */
export function readItemFile({ path, workspaceId }: Read) {
    return onceOnDisk(workspaceId, path, (now) =>
        bridge.collections.readItem({ path: now, workspaceId }),
    );
}

/** The one way it is written. */
export function writeItemFile({ fields, path, workspaceId }: Write) {
    return onceOnDisk(workspaceId, path, (now) =>
        bridge.collections.writeItem({ fields, path: now, workspaceId }),
    );
}

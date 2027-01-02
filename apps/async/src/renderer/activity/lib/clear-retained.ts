import { connectionsStore } from '../../features/connections/connections-store.js';
import { sendMessage } from '../../features/connections/lib/send-message.js';

/**
 * Has the broker let go of what it keeps for a topic: an empty publish with the retain mark. It
 * waits for the broker's answer, which the line of the publish then says.
 */
export async function clearRetained(connectionId: string, topic: string): Promise<void> {
    const workspaceId = connectionsStore.getState().homes[connectionId];

    if (workspaceId === undefined) {
        return;
    }

    await sendMessage({
        connectionId,
        delivery: { qos: 1, retain: true },
        event: topic,
        itemPath: null,
        literalEvent: true,
        origin: null,
        template: '',
        workspaceId,
    });
}

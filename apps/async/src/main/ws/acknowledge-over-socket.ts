import { failure, wsAcknowledgeRequestSchema, type Empty, type Result } from '@mandor/ipc';

import { socketAttempt } from './socket-attempt.js';
import type { SocketManager } from './socket-manager.js';

/** Answers the broker for one message, over the socket that received it. */
export async function acknowledgeOverSocket(
    manager: Pick<SocketManager, 'acknowledge'>,
    raw: unknown,
): Promise<Result<Empty>> {
    const request = wsAcknowledgeRequestSchema.safeParse(raw);

    if (!request.success) {
        return failure('bad-request', request.error.message);
    }

    return socketAttempt('stomp-ack-failed', async () => {
        await manager.acknowledge(request.data);
    });
}

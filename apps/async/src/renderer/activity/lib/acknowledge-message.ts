import { asyncBridge } from '../../app/async-bridge.js';
import { reportFailure } from '../../features/connections/lib/report-failure.js';
import type { AckAnswer, ConnectionMessageEntry } from '../activity-entry.js';
import { activityStore } from '../activity-store.js';

/** Which answer refuses the message. */
const REFUSES: Readonly<Record<AckAnswer, boolean>> = { acknowledged: false, rejected: true };

/**
 * Tells the broker what the person did with a message that waited for it, and says it on its
 * line, and whether the broker confirmed it. A refusal gets a line of its own, as a code the
 * interface translates.
 */
export async function acknowledgeMessage(
    connectionId: string,
    { detail, id }: ConnectionMessageEntry,
    answer: AckAnswer,
): Promise<void> {
    const subscription = detail.properties?.subscriptionIds?.[0];
    const result = await asyncBridge.ws.acknowledge({
        connectionId,
        messageId: detail.eventId ?? '',
        ...(subscription === undefined ? {} : { subscription }),
        refuse: REFUSES[answer],
    });

    if (!result.ok) {
        reportFailure(connectionId, result.error);

        return;
    }

    activityStore.getState().answerMessage(id, answer, result.value.confirmed);
}

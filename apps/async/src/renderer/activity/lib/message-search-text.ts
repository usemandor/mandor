import type { ActivityRecord } from '@mandor/ipc';

import { shownPropertiesOf } from './broker-properties.js';

/** What the row and its detail say of a gRPC call beside the message: its method and its end. */
function callText({ grpc }: ActivityRecord): (string | undefined)[] {
    const status = grpc?.status;

    return [grpc?.method, status && `${status.name} (${String(status.code)})`, status?.message];
}

/** What came beside the payload of a broker, and why it turned something down. */
function brokerText({ properties, reason }: ActivityRecord): (string | undefined)[] {
    return [...shownPropertiesOf(properties).flatMap(({ values }) => values), reason];
}

/**
 * The text a frame carries to the search of the timeline: the item it was written in, the named
 * event, its id when the server gave one, the whole payload, and what its row and its detail say
 * beside it.
 * The row reads only the head of a frame, but the search asks for what the frame said — a
 * payload longer than a row is still what a query has to find.
 *
 * A frame that was never text leaves its bytes out: the base64 it travelled in is not what
 * arrived, and a query matching on an encoding finds things no frame said.
 */
export function messageSearchText(record: ActivityRecord): string {
    const { binary, data, event, eventId, origin } = record;
    const payload = binary === true ? undefined : data;

    return [origin, event, eventId, payload, ...callText(record), ...brokerText(record)]
        .filter((part) => part !== undefined && part !== '')
        .join(' ');
}

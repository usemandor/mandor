import { degradation, type Degradation, type ImportResource } from '@mandor/interop-core';
import { connectionUrlSchema } from '@mandor/schema';

/** The connections a workspace can keep, and a line for each server that makes none. */
export type HeldConnections = { connections: ImportResource[]; notes: Degradation[] };

/** The protocol of a server nobody dials here, said by the connection that would be its own. */
function undialedProtocol({ degradations }: ImportResource): string | undefined {
    return degradations.find(({ code }) => code === 'protocolAsWebsocket')?.values['protocol'];
}

/**
 * A server of another protocol whose address a connection cannot hold, `kafka://…`, makes none:
 * writing it would be refused. The rest of the document enters, and the server is named.
 */
export function heldConnections(resources: readonly ImportResource[]): HeldConnections {
    const held: HeldConnections = { connections: [], notes: [] };

    for (const resource of resources) {
        const protocol = undialedProtocol(resource);

        if (
            protocol === undefined ||
            connectionUrlSchema.safeParse(resource.fields['url']).success
        ) {
            held.connections.push(resource);
        } else {
            held.notes.push(
                degradation('serverWithoutTransport', { server: resource.name, protocol }),
            );
        }
    }

    return held;
}

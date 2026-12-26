import {
    CONNECTION_TRANSPORTS,
    connectionEnvironmentOf,
    connectionExtrasOf,
    type ConnectionTransport,
} from '@mandor/schema';

/** The parts of a connection beyond its name, address and transport, as the schema reads them. */
type ConnectionExtras = ReturnType<typeof connectionExtrasOf>;

/** What an import writes of a connection: every part of it that a document can say. */
export type ConnectionWritten = Omit<ConnectionExtras, 'headers'> & {
    name: string;
    transport: ConnectionTransport;
    url: string;
    headers?: NonNullable<ConnectionExtras['headers']>;
    environmentId?: string | null;
};

/**
 * What writing a connection of an import puts in its file, from the fields of the document and the
 * name of the resource: the name, the transport it goes with (an unknown one is the websocket),
 * the address, the headers, query, notes, auth, settings and scripts of the document that are
 * valid, and the environment it names. A part the document does not say is not here, so an update
 * leaves it as it stands; nor are the id and the claim, which are the plan's and the writer's.
 *
 * Writing and comparing read a connection through this one function, because a part the writer
 * puts in the file and the comparison leaves out is a change that passes for none.
 */
export function connectionWrittenOf(
    name: string,
    fields: Readonly<Record<string, unknown>>,
): ConnectionWritten {
    const { headers, ...extras } = connectionExtrasOf(fields);
    const url = fields['url'];

    return {
        name: typeof fields['name'] === 'string' ? fields['name'] : name,
        transport:
            CONNECTION_TRANSPORTS.find((transport) => transport === fields['transport']) ??
            'websocket',
        url: typeof url === 'string' ? url : '',
        ...extras,
        ...(headers === undefined ? {} : { headers }),
        ...connectionEnvironmentOf(fields),
    };
}

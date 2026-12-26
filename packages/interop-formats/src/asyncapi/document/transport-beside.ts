import { type InteropDocument, type InteropOperation, NAME_BESIDE } from '@mandor/interop-core';

import { SENDING_TRANSPORTS, type SendingTransport } from './transport-of-channel.js';
import { wireOfOperation } from './wire-of-operation.js';

/** The key an operation says its transport under, beside what the format has a word for. */
export const TRANSPORT_BESIDE = 'x-mandor-transport';

/**
 * What an operation says of its transport: nothing, unless whoever reads the document would take
 * it for another one, or its event for a namespace.
 */
export function transportBeside(
    operation: InteropOperation,
    document: Pick<InteropDocument, 'channels' | 'servers'>,
): Record<string, unknown> {
    const { transport } = operation;
    const read = wireOfOperation({ ...operation, transport: undefined }, document);
    const isClear = read.transport === transport && read.event === undefined;

    return transport === undefined || isClear ? {} : { [TRANSPORT_BESIDE]: transport };
}

/** The transport an operation says, or undefined when it leaves it to the servers of its channel. */
export function transportSaid(
    written: Record<string, unknown> | undefined,
): SendingTransport | undefined {
    const said = written?.[TRANSPORT_BESIDE];

    return SENDING_TRANSPORTS.find((transport) => transport === said);
}

/** The name an operation says for its item, or undefined when it came from no workspace. */
export function nameSaid({ extras }: Pick<InteropOperation, 'extras'>): string | undefined {
    const said = extras[NAME_BESIDE];

    return typeof said === 'string' && said.trim() !== '' ? said : undefined;
}

export function nameBeside(operation: Pick<InteropOperation, 'extras'>): Record<string, unknown> {
    const name = nameSaid(operation);

    return name === undefined ? {} : { [NAME_BESIDE]: name };
}

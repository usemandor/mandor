import type { AsyncAPIDocumentInterface, ChannelInterface } from '@asyncapi/parser';
import { type Degradation, degradation, isRecord } from '@mandor/interop-core';

/**
 * The address of a channel with the default of each parameter written in it, as a server enters
 * with the defaults of its variables. A parameter with none stays as the template writes it.
 */
export function filledAddress(channel: ChannelInterface): { address: string; filled: string[] } {
    let address = channel.address() ?? '';
    const filled: string[] = [];

    for (const parameter of channel.parameters().all()) {
        const hole = `{${parameter.id()}}`;
        const value =
            defaultOf(parameter.json<Record<string, unknown>>()) || `{{${parameter.id()}}}`;

        if (address.includes(hole)) {
            address = address.replaceAll(hole, () => value);
            filled.push(`${parameter.id()} = ${value}`);
        }
    }

    return { address, filled };
}

/** Which parameters each channel enters filled with: the address no longer says it by itself. */
export function parameterNotes(document: AsyncAPIDocumentInterface): Degradation[] {
    return document
        .channels()
        .all()
        .flatMap((channel) => {
            const { filled } = filledAddress(channel);
            const values = { channel: channel.id(), values: filled.join(', ') };

            return filled.length === 0 ? [] : [degradation('channelParametersFilled', values)];
        });
}

/** 3.x writes the default on the parameter and 2.x in its schema. */
function defaultOf(parameter: Record<string, unknown>): string {
    const { default: stated, schema } = parameter;
    const value = stated ?? (isRecord(schema) ? schema['default'] : undefined);

    return ['string', 'number', 'boolean'].includes(typeof value) ? String(value) : '';
}

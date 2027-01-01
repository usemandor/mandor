import type { InteropServer } from '@mandor/interop-core';
import { type MqttOptions, mqttOptionsSchema, mqttMessageItemSchema } from '@mandor/schema';
import { z } from 'zod';

const { shape } = mqttOptionsSchema;
const { qos, retain } = mqttMessageItemSchema.shape;

const OTHER_VERSIONS = ['3.1.1'];

const WILL = z
    .object({
        topic: z.string(),
        message: z.string().default('').catch(''),
        qos: qos.catch(undefined),
        retain: retain.catch(undefined),
    })
    .optional()
    .catch(undefined);

const BINDING = z.object({
    clientId: shape.clientId.catch(undefined),
    cleanSession: shape.cleanStart.catch(undefined),
    keepAlive: shape.keepaliveSeconds.catch(undefined),
    sessionExpiryInterval: shape.sessionExpirySeconds.catch(undefined),
    maximumPacketSize: z.number().int().positive().optional().catch(undefined),
    lastWill: WILL,
});

function willOf(will: z.output<typeof WILL>): MqttOptions['will'] {
    if (will === undefined) {
        return undefined;
    }

    const { message, ...rest } = will;

    return { ...rest, payload: message };
}

/** The size limit the app holds in KiB, of the bytes a document says. */
function kibOf(bytes: number | undefined): number | undefined {
    const kib = bytes === undefined ? undefined : Math.ceil(bytes / 1024);

    return shape.maximumMessageSizeKiB.catch(undefined).parse(kib);
}

/**
 * The settings a server says of its broker in the words of the format, for a document Mandor did
 * not write: its protocol version and its `mqtt` binding. Nothing said, and the defaults stand.
 */
export function mqttSettingsOf({
    protocolVersion,
    extras,
}: InteropServer): MqttOptions | undefined {
    const bindings = z.object({ mqtt: BINDING }).safeParse(extras['bindings']).data;
    const binding = bindings?.mqtt;
    const settings = {
        // Only the other version is worth saying: 5 is what a connection without one speaks.
        version: shape.version
            .catch(undefined)
            .parse(OTHER_VERSIONS.find((version) => version === protocolVersion)),
        clientId: binding?.clientId,
        cleanStart: binding?.cleanSession,
        keepaliveSeconds: binding?.keepAlive,
        sessionExpirySeconds: binding?.sessionExpiryInterval,
        maximumMessageSizeKiB: kibOf(binding?.maximumPacketSize),
        will: willOf(binding?.lastWill),
    };
    const held = Object.entries(settings).filter(([, value]) => value !== undefined);

    return held.length === 0 ? undefined : mqttOptionsSchema.parse(Object.fromEntries(held));
}

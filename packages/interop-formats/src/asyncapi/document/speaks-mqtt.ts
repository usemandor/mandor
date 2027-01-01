import type { InteropServer } from '@mandor/interop-core';

/** The protocols a document calls a broker by; `mqtt5` is the obsolete one of the standard. */
const MQTT_PROTOCOLS = new Set(['mqtt', 'mqtt5', 'mqtts', 'secure-mqtt']);

/** Whether a server is a broker spoken to with MQTT, by its protocol. */
export function speaksMqtt({ protocol }: InteropServer): boolean {
    return MQTT_PROTOCOLS.has(protocol);
}

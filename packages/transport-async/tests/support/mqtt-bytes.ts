/** Packets written by hand, for what `mqtt-packet` cannot say: pairs in any order. */

/** An MQTT 5 CONNACK that accepts. */
export const CONNACK_5 = Buffer.from([0x20, 0x03, 0x00, 0x00, 0x00]);

function text(value: string): number[] {
    return [0, Buffer.byteLength(value), ...Buffer.from(value)];
}

export function userProperty(name: string, value: string): number[] {
    return [0x26, ...text(name), ...text(value)];
}

/** An MQTT 5 PUBLISH to `t` with these properties, each already written; all under 128 bytes. */
export function publishBytes(properties: number[][], qos: 0 | 1 | 2, messageId = 9): Buffer {
    const block = properties.flat();
    const id = qos === 0 ? [] : [0, messageId];
    const body = [...text('t'), ...id, block.length, ...block, ...Buffer.from('x')];

    return Buffer.from([0x30 | (qos << 1), body.length, ...body]);
}

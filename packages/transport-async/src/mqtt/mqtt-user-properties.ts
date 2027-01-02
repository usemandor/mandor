import type { MqttClient as Library } from 'mqtt';

import type { PacketTap } from './mqtt-packet-guard.js';

type UserPair = readonly [string, string];

const PUBLISH = 3;
const USER_PROPERTY = 0x26;

/** The bytes each property of a PUBLISH takes after its identifier. */
const SIZES: Readonly<Record<number, (bytes: Buffer, at: number) => number>> = {
    0x01: () => 1,
    0x02: () => 4,
    0x03: prefixed,
    0x08: prefixed,
    0x09: prefixed,
    0x0b: (bytes, at) => varintAt(bytes, at)?.size ?? 1,
    0x23: () => 2,
    [USER_PROPERTY]: (bytes, at) => {
        const name = prefixed(bytes, at);

        return name + prefixed(bytes, at + name);
    },
};

/**
 * The pairs of each PUBLISH as they travelled, by the packet the library handed on. The parser
 * gathers them by name, which loses their order, and drops an empty value its name repeats.
 */
const TRAVELLED = new WeakMap<object, UserPair[]>();

function shortAt(bytes: Buffer, at: number): number {
    return at + 2 <= bytes.length ? bytes.readUInt16BE(at) : 0;
}

/** A string or binary value: two bytes of length and what they announce. */
function prefixed(bytes: Buffer, at: number): number {
    return 2 + shortAt(bytes, at);
}

function textAt(bytes: Buffer, at: number): string {
    return bytes.toString('utf8', at + 2, at + prefixed(bytes, at));
}

function varintAt(bytes: Buffer, at: number): { value: number; size: number } | undefined {
    let value = 0;

    for (const [index, byte] of bytes.subarray(at, at + 4).entries()) {
        value += (byte & 0x7f) * 128 ** index;

        if ((byte & 0x80) === 0) {
            return { value, size: index + 1 };
        }
    }

    return undefined;
}

/** The property block at the head of a PUBLISH body, or nothing while it is not all in. */
function blockOf(head: Buffer, qos: number): Buffer | undefined {
    const at = 2 + shortAt(head, 0) + (qos > 0 ? 2 : 0);
    const length = varintAt(head, at);

    if (length === undefined) {
        return undefined;
    }

    const from = at + length.size;

    return from + length.value <= head.length
        ? head.subarray(from, from + length.value)
        : undefined;
}

function pairsIn(block: Buffer): UserPair[] {
    const pairs: UserPair[] = [];
    let at = 0;

    while (at < block.length) {
        const id = block.readUInt8(at);
        const value = at + 1;

        if (id === USER_PROPERTY) {
            pairs.push([textAt(block, value), textAt(block, value + prefixed(block, value))]);
        }

        // Past a property nobody knows, nothing can be read: the library refuses the packet.
        at = value + (SIZES[id]?.(block, value) ?? block.length);
    }

    return pairs;
}

/** What the guard of an MQTT 5 line reads the user properties of each PUBLISH with. */
export function userPropertyTap(): PacketTap & { follow: (client: Pick<Library, 'on'>) => void } {
    const read: UserPair[][] = [];
    let head: { qos: number; bytes: Buffer } | undefined;

    return {
        begin: (first) => {
            head =
                first >> 4 === PUBLISH
                    ? { qos: (first >> 1) & 3, bytes: Buffer.alloc(0) }
                    : undefined;
        },
        body: (bytes) => {
            if (head === undefined) {
                return;
            }

            head.bytes = head.bytes.length === 0 ? bytes : Buffer.concat([head.bytes, bytes]);

            const block = blockOf(head.bytes, head.qos);

            if (block !== undefined) {
                read.push(pairsIn(block));
                head = undefined;
            }
        },
        // The library parses the packets in the order their bytes came through the guard.
        follow: (client) => {
            client.on('packetreceive', (packet) => {
                if (packet.cmd !== 'publish') {
                    return;
                }

                const pairs = read.shift();

                if (pairs !== undefined) {
                    TRAVELLED.set(packet, pairs);
                }
            });
        },
    };
}

export function travelledPairsOf(packet: object): UserPair[] | undefined {
    return TRAVELLED.get(packet);
}

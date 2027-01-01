import { MqttError } from './mqtt-error.js';

/** The first byte of a CONNACK, the only packet a broker may open with. */
const CONNACK = 0x20;
const PUBLISH = 3;
/** What the answers of a broker may take however small the cap of a message is. */
const CONTROL_FLOOR = 64 * 1024;
const LENGTH_BYTES = 4;

type Header = { type: number; length: number; lengthBytes: number };

/**
 * Reads the fixed header of each packet as its bytes arrive, before the library gathers any body:
 * a broker that announces more than the cap is cut while nothing of it is held. It looks at
 * headers only and changes nothing.
 */
export function packetGuard(cap: number): (chunk: Buffer) => MqttError | undefined {
    let header: Header | undefined;
    let remaining = 0;
    let first = true;

    function startHeader(byte: number): MqttError | undefined {
        if (first && byte !== CONNACK) {
            return new MqttError('foreign', 'what answers does not speak MQTT');
        }

        first = false;
        header = { type: byte >> 4, length: 0, lengthBytes: 0 };

        return undefined;
    }

    function readLength(current: Header, byte: number): MqttError | undefined {
        current.length += (byte & 0x7f) * 128 ** current.lengthBytes;
        current.lengthBytes += 1;

        if ((byte & 0x80) !== 0) {
            return current.lengthBytes < LENGTH_BYTES
                ? undefined
                : new MqttError('protocol', 'the length of a packet does not end');
        }

        return endHeader(current);
    }

    function endHeader({ type, length }: Header): MqttError | undefined {
        const limit = type === PUBLISH ? cap : Math.max(cap, CONTROL_FLOOR);

        header = undefined;
        remaining = length;

        return length <= limit
            ? undefined
            : new MqttError('too-large', `a packet of ${String(length)} bytes passes the cap`);
    }

    return (chunk) => {
        let at = 0;

        while (at < chunk.length) {
            const skipped = Math.min(remaining, chunk.length - at);

            if (skipped > 0) {
                remaining -= skipped;
                at += skipped;
                continue;
            }

            const byte = chunk.readUInt8(at);
            const failure = header === undefined ? startHeader(byte) : readLength(header, byte);

            if (failure !== undefined) {
                return failure;
            }

            at += 1;
        }

        return undefined;
    };
}

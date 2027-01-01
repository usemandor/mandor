/** Where the flags sit past the fixed header: after the name `MQTT` and the level byte. */
const FLAGS_AT = 7;
const USERNAME_FLAG = 0x80;

function variableInteger(value: number): Buffer {
    const bytes: number[] = [];
    let rest = value;

    do {
        const byte = rest % 128;

        rest = Math.floor(rest / 128);
        bytes.push(rest > 0 ? byte | 0x80 : byte);
    } while (rest > 0);

    return Buffer.from(bytes);
}

/** How many bytes the first packet of `bytes` takes, once its header is whole. */
export function firstPacketSize(bytes: Buffer): { header: number; total: number } | undefined {
    let length = 0;

    for (let index = 1; index < bytes.length; index += 1) {
        const byte = bytes.readUInt8(index);

        length += (byte & 0x7f) * 128 ** (index - 1);

        if ((byte & 0x80) === 0) {
            return { header: index + 1, total: index + 1 + length };
        }
    }

    return undefined;
}

/**
 * The CONNECT of MQTT 5 with a password and no user name. The protocol takes it, but the library
 * only writes a password beside a user name: this drops the empty one it was handed. The password
 * is the last field, so the empty name is the two bytes before it.
 */
export function withoutUserName(connect: Buffer, passwordBytes: number): Buffer {
    const { header } = firstPacketSize(connect) as { header: number };
    const body = connect.subarray(header);
    const password = body.length - passwordBytes - 2;
    const next = Buffer.concat([body.subarray(0, password - 2), body.subarray(password)]);

    next.writeUInt8(next.readUInt8(FLAGS_AT) & ~USERNAME_FLAG, FLAGS_AT);

    return Buffer.concat([connect.subarray(0, 1), variableInteger(next.length), next]);
}

import type { MqttClient as Library, Packet } from 'mqtt';

/** The packets a call to the library writes before it returns: none when it held them back. */
export function packetsWrittenBy(
    client: Pick<Library, 'on' | 'off'>,
    act: () => void,
): readonly Packet[] {
    const written: Packet[] = [];

    function note(packet: Packet): void {
        written.push(packet);
    }

    client.on('packetsend', note);

    try {
        act();
    } finally {
        client.off('packetsend', note);
    }

    return written;
}
